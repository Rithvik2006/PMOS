"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { departmentFormSchema } from "@/lib/validation/department";

export async function createDepartment(values: unknown) {
  const actor = await requireRole("administrator", "lcp", "pm_manager");
  const parsed = departmentFormSchema.parse(values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("departments")
    .insert({ name: parsed.name, department_type: parsed.department_type })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "departments",
    recordId: data.id,
    action: "create",
    newValue: data,
  });

  revalidatePath("/organization/departments");
  return data;
}

export async function renameDepartment(id: string, values: unknown) {
  const actor = await requireRole("administrator", "lcp", "pm_manager");
  const parsed = departmentFormSchema.parse(values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("departments").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("departments")
    .update({ name: parsed.name, department_type: parsed.department_type })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "departments",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/organization/departments");
  return data;
}

// Hard-deletes a department, cascading to everything scoped under it —
// every user in it, and everything tied to those users in turn (teams,
// attendance, PDPs, performance, audit history, activity log entries,
// etc. — see the cascade_delete_users_and_departments migration). Uses the
// service-role client for the same reason as deleteUser(): the cascade
// fans out across tables whose own DELETE policies don't all cover every
// role this action is authorized for.
export async function deleteDepartment(id: string) {
  const actor = await requireRole("administrator", "lcp", "pm_manager");
  if (id === actor.department_id) {
    throw new Error("You can't delete your own department — it would delete your account along with it.");
  }

  const admin = createAdminClient();
  const { data: before } = await admin.from("departments").select("*").eq("id", id).single();
  if (!before) throw new Error("Department not found");

  const { error } = await admin.from("departments").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "departments",
    recordId: id,
    action: "delete",
    previousValue: before,
  });

  revalidatePath("/organization/departments");
}

export async function setDepartmentActive(id: string, isActive: boolean) {
  const actor = await requireRole("administrator", "lcp", "pm_manager");

  const supabase = await createClient();
  const { data: before } = await supabase.from("departments").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("departments")
    .update({ is_active: isActive })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "departments",
    recordId: id,
    action: isActive ? "restore" : "archive",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/organization/departments");
  return data;
}
