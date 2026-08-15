"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import {
  createUserFormSchema,
  updateUserFormSchema,
  setPasswordFormSchema,
} from "@/lib/validation/user";

// Creates a user: the actor sets the login email + password directly
// (service role, no invite email — PMOS doesn't depend on Supabase's
// email sending or its free-tier rate limits), then inserts their
// public.users profile through the RLS-enforced client so the actual
// "who is allowed to create a user" decision is enforced by RLS, not
// just this guard. If the new user is a senior_manager, their team row
// is auto-created in the same step so /sm/team never has to handle a
// missing-team case.
export async function createUser(values: unknown) {
  const actor = await requireRole("administrator", "lcp", "pm_manager");
  const parsed = createUserFormSchema.parse(values);

  const admin = createAdminClient();

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: parsed.email,
    password: parsed.password,
    email_confirm: true,
  });

  if (createError || !created.user) {
    throw new Error(createError?.message ?? "Failed to create login credentials");
  }

  const supabase = await createClient();
  const { data: newUser, error: insertError } = await supabase
    .from("users")
    .insert({
      id: created.user.id,
      email: parsed.email,
      full_name: parsed.full_name,
      role: parsed.role,
      department_id: parsed.department_id,
      phone: parsed.phone || null,
    })
    .select()
    .single();

  if (insertError) {
    // Roll back the auth account so we don't leave an orphaned login.
    await admin.auth.admin.deleteUser(created.user.id);
    throw new Error(insertError.message);
  }

  if (parsed.role === "senior_manager") {
    if (!parsed.department_id) throw new Error("Department is required for a Senior Manager");

    const { error: teamError } = await admin.from("teams").insert({
      team_leader_id: newUser.id,
      department_id: parsed.department_id,
    });
    if (teamError) throw new Error(teamError.message);
  }

  if (parsed.role === "senior_manager" && parsed.reports_to_id) {
    const { error: hierarchyError } = await admin.from("hierarchy").insert({
      user_id: newUser.id,
      reports_to_id: parsed.reports_to_id,
      department_id: parsed.department_id!,
    });
    if (hierarchyError) throw new Error(hierarchyError.message);
  }

  await logActivity({
    actor,
    module: "users",
    recordId: newUser.id,
    action: "create",
    newValue: newUser,
  });

  revalidatePath("/organization/users");
  revalidatePath("/organization/hierarchy");
  return newUser;
}

export async function updateUser(values: unknown) {
  const actor = await requireRole("administrator", "lcp", "pm_manager");
  const parsed = updateUserFormSchema.parse(values);
  const { id } = parsed;
  // reports_to_id is handled by reassignHierarchy(), not this action —
  // pick only the columns that belong on public.users.
  const patch = {
    full_name: parsed.full_name,
    email: parsed.email,
    role: parsed.role,
    department_id: parsed.department_id,
    phone: parsed.phone,
    is_active: parsed.is_active,
  };

  const supabase = await createClient();
  const { data: before } = await supabase.from("users").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("users")
    .update(patch)
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "users",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/organization/users");
  return data;
}

// Administrator/LCP/PM Manager can set (or reset) any user's login
// password directly — no email flow involved.
export async function setUserPassword(values: unknown) {
  const actor = await requireRole("administrator", "lcp", "pm_manager");
  const parsed = setPasswordFormSchema.parse(values);

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(parsed.id, {
    password: parsed.password,
  });

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "users",
    recordId: parsed.id,
    action: "update",
    newValue: { password_reset: true },
  });

  return { success: true };
}

// Hard-deletes a user: the public.users row (which cascades to everything
// tied to them — attendance, PDPs, performance, audit history, activity log
// entries, teams they lead and everything under those teams, etc. — see the
// cascade_delete_users_and_departments migration), then their Supabase Auth
// login. Uses the service-role client since the cascade fans out across
// dozens of tables whose own DELETE policies don't all cover every role
// this action is authorized for (e.g. LCP) — the requireRole check above is
// the real authorization gate, not per-table RLS.
export async function deleteUser(id: string) {
  const actor = await requireRole("administrator", "lcp", "pm_manager");
  if (id === actor.id) throw new Error("You can't delete your own account.");

  const admin = createAdminClient();
  const { data: before } = await admin.from("users").select("*").eq("id", id).single();
  if (!before) throw new Error("User not found");

  const { error } = await admin.from("users").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await admin.auth.admin.deleteUser(id);

  await logActivity({
    actor,
    module: "users",
    recordId: id,
    action: "delete",
    previousValue: before,
  });

  revalidatePath("/organization/users");
}

export async function setUserActive(id: string, isActive: boolean) {
  const actor = await requireRole("administrator", "lcp", "pm_manager");

  const supabase = await createClient();
  const { data: before } = await supabase.from("users").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("users")
    .update({ is_active: isActive })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "users",
    recordId: id,
    action: isActive ? "restore" : "archive",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/organization/users");
  return data;
}
