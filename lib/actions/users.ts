"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrgManager } from "@/lib/auth/guards";
import type { CurrentUser } from "@/lib/auth/session";
import { logActivity } from "@/lib/activity-log";
import {
  createUserFormSchema,
  updateUserFormSchema,
  setPasswordFormSchema,
  terminateUserFormSchema,
  resignUserFormSchema,
  bulkImportRowSchema,
  resolveBulkImportRole,
  type CreateUserFormValues,
  type BulkImportResult,
} from "@/lib/validation/user";
import { parseOrThrow } from "@/lib/validation/parse";

function generateTempPassword(): string {
  return randomBytes(9).toString("base64url");
}

// Shared by createUser() and bulkCreateUsers(): creates the Supabase Auth
// login (service role, no invite email — TEA doesn't depend on Supabase's
// email sending or its free-tier rate limits), then inserts the
// public.users profile through the RLS-enforced client so the actual "who
// is allowed to create a user" decision is enforced by RLS, not just the
// requireOrgManager() guard. If the new user is a senior_manager, their
// team row (and optional hierarchy row) is created in the same step so
// /sm/team never has to handle a missing-team case. must_change_password
// is always set — every account created here has a password the actor
// chose or generated on the user's behalf, not one the user picked.
async function createUserRow(
  parsed: CreateUserFormValues,
  actor: CurrentUser,
  admin: ReturnType<typeof createAdminClient>,
) {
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
      must_change_password: true,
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

  if (parsed.role === "vice_president" && parsed.extra_department_ids.length > 0) {
    const { error: extraDeptError } = await admin.from("user_departments").insert(
      parsed.extra_department_ids.map((department_id) => ({ user_id: newUser.id, department_id, created_by: actor.id })),
    );
    if (extraDeptError) throw new Error(extraDeptError.message);
  }

  await logActivity({
    actor,
    module: "users",
    recordId: newUser.id,
    action: "create",
    newValue: newUser,
  });

  return newUser;
}

export async function createUser(values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(createUserFormSchema, values);
  const admin = createAdminClient();

  const newUser = await createUserRow(parsed, actor, admin);

  revalidatePath("/organization/users");
  revalidatePath("/organization/hierarchy");
  return newUser;
}

// Bulk-creates VP/LCP/Senior Manager accounts from parsed CSV rows. Each
// row is resolved (department name -> id, reports-to email -> VP id) and
// validated independently, and failures don't abort the batch — the
// caller gets a per-row result so a typo in row 12 doesn't lose rows 1-11.
// Passwords are always generated here (never read from the CSV) so
// plaintext credentials never sit in a spreadsheet file.
export async function bulkCreateUsers(rows: unknown[]): Promise<BulkImportResult[]> {
  const actor = await requireOrgManager();
  const admin = createAdminClient();
  const supabase = await createClient();

  const [{ data: departments }, { data: existingVps }] = await Promise.all([
    supabase.from("departments").select("id, name").eq("is_active", true),
    supabase.from("users").select("id, email").eq("role", "vice_president"),
  ]);

  const departmentByName = new Map(
    (departments ?? []).map((d) => [d.name.trim().toLowerCase(), d.id]),
  );
  const vpByEmail = new Map(
    (existingVps ?? []).map((vp) => [vp.email.trim().toLowerCase(), vp.id]),
  );

  const results: BulkImportResult[] = [];

  for (let i = 0; i < rows.length; i++) {
    const rowNumber = i + 2; // header is row 1 in the source CSV
    const rawRow = rows[i];
    const rowLabel =
      rawRow && typeof rawRow === "object" && "full_name" in rawRow
        ? String((rawRow as { full_name?: unknown }).full_name ?? "")
        : "";
    const rowEmail =
      rawRow && typeof rawRow === "object" && "email" in rawRow
        ? String((rawRow as { email?: unknown }).email ?? "")
        : "";

    try {
      const row = parseOrThrow(bulkImportRowSchema, rawRow);
      const role = resolveBulkImportRole(row.role);
      if (!role) {
        throw new Error(`Unrecognized role "${row.role}" (expected Vice President, LCP, or Senior Manager)`);
      }

      let departmentId: string | null = null;
      if (role !== "lcp") {
        if (!row.department) throw new Error("Department is required for this role");
        const resolved = departmentByName.get(row.department.trim().toLowerCase());
        if (!resolved) throw new Error(`Unknown department "${row.department}"`);
        departmentId = resolved;
      }

      let reportsToId: string | null = null;
      if (role === "senior_manager" && row.reports_to_email) {
        const resolved = vpByEmail.get(row.reports_to_email.trim().toLowerCase());
        if (!resolved) throw new Error(`No Vice President found with email "${row.reports_to_email}"`);
        reportsToId = resolved;
      }

      const password = generateTempPassword();
      const parsed = parseOrThrow(createUserFormSchema, {
        full_name: row.full_name,
        email: row.email,
        role,
        department_id: departmentId,
        extra_department_ids: [],
        phone: row.phone || "",
        reports_to_id: reportsToId,
        password,
      });

      const newUser = await createUserRow(parsed, actor, admin);
      // A newly created Senior Manager becomes eligible as a reports_to
      // target for later rows in the same batch.
      if (role === "vice_president") vpByEmail.set(row.email.trim().toLowerCase(), newUser.id);

      results.push({
        row: rowNumber,
        full_name: row.full_name,
        email: row.email,
        status: "success",
        generated_password: password,
      });
    } catch (err) {
      results.push({
        row: rowNumber,
        full_name: rowLabel,
        email: rowEmail,
        status: "error",
        error_message: err instanceof Error ? err.message : "Failed to create user",
      });
    }
  }

  revalidatePath("/organization/users");
  revalidatePath("/organization/hierarchy");
  return results;
}

export async function updateUser(values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(updateUserFormSchema, values);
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

  // public.users.email is just a display copy — the login itself is
  // gated by Supabase Auth's own email on the auth.users row. Compared
  // against Auth's own current email, not public.users.email: a row
  // edited before this sync existed can have the two already out of
  // step, and diffing against the (also-wrong) public.users value would
  // never detect that drift, silently leaving Auth stuck on the old
  // address forever. Auth is updated first so a duplicate/invalid address
  // is rejected before public.users is touched at all.
  if (parsed.email) {
    const admin = createAdminClient();
    const { data: authUser } = await admin.auth.admin.getUserById(id);
    if (authUser?.user && authUser.user.email !== parsed.email) {
      const { error: authError } = await admin.auth.admin.updateUserById(id, {
        email: parsed.email,
        email_confirm: true,
      });
      if (authError) throw new Error(`Failed to update login email: ${authError.message}`);
    }
  }

  const { data, error } = await supabase
    .from("users")
    .update(patch)
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  // Sync extra departments (VP-only) — diff against what's already stored
  // rather than delete-then-reinsert-everything, so unrelated created_at/by
  // history on unchanged rows isn't churned.
  if (parsed.role === "vice_president" || (before?.role === "vice_president" && parsed.role === undefined)) {
    const { data: existingExtra } = await supabase
      .from("user_departments")
      .select("id, department_id")
      .eq("user_id", id);

    const nextIds = new Set(parsed.extra_department_ids ?? []);
    const existingIds = new Set((existingExtra ?? []).map((r) => r.department_id));

    const toRemove = (existingExtra ?? []).filter((r) => !nextIds.has(r.department_id));
    const toAdd = [...nextIds].filter((departmentId) => !existingIds.has(departmentId));

    if (toRemove.length > 0) {
      await supabase.from("user_departments").delete().in("id", toRemove.map((r) => r.id));
    }
    if (toAdd.length > 0) {
      await supabase.from("user_departments").insert(
        toAdd.map((department_id) => ({ user_id: id, department_id, created_by: actor.id })),
      );
    }
  } else if (before?.role === "vice_president" && parsed.role) {
    // No longer a VP — extra departments don't apply to any other role.
    await supabase.from("user_departments").delete().eq("user_id", id);
  }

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
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(setPasswordFormSchema, values);

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(parsed.id, {
    password: parsed.password,
  });

  if (error) throw new Error(error.message);

  // An admin-driven reset still shouldn't leave the admin's chosen
  // password in place indefinitely — force the user to set their own.
  await admin.from("users").update({ must_change_password: true }).eq("id", parsed.id);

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
  const actor = await requireOrgManager();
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

// Ends someone's membership: same is_active=false as setUserActive's
// disable direction, but requires a reason (recorded on the activity log)
// since this is meant to be a deliberate, accountable action rather than a
// quick toggle.
// The is_active trigger stamps left_at = now(); this overrides it with the
// date the org manager picked (noon UTC so timezones can't shift the day),
// on the login and its linked roster row.
async function applyDepartureDate(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  teamMemberId: string | null,
  date: string,
  separationType: "resigned" | "terminated",
) {
  await supabase
    .from("users")
    .update({ left_at: `${date}T12:00:00Z`, separation_type: separationType })
    .eq("id", userId);
  if (teamMemberId) {
    await supabase.from("team_members").update({ left_at: date, separation_type: separationType }).eq("id", teamMemberId);
  }
}

export async function terminateUser(id: string, values: unknown) {
  const actor = await requireOrgManager();
  if (id === actor.id) throw new Error("You can't terminate your own account.");
  const { reason, effective_date } = parseOrThrow(terminateUserFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("users").select("*").eq("id", id).single();
  if (!before) throw new Error("User not found");

  const { data, error } = await supabase
    .from("users")
    .update({ is_active: false })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await applyDepartureDate(supabase, id, before.team_member_id, effective_date, "terminated");

  await logActivity({
    actor,
    module: "users",
    recordId: id,
    action: "archive",
    previousValue: before,
    newValue: data,
    reason,
  });

  revalidatePath("/organization/users");
  return data;
}

// Same is_active=false effect as terminateUser, logged separately (action
// "resign") so the activity log can distinguish someone who chose to leave
// from someone who was let go — a note is optional rather than required
// since "they resigned" is already the reason.
export async function resignUser(id: string, values: unknown) {
  const actor = await requireOrgManager();
  if (id === actor.id) throw new Error("You can't resign your own account.");
  const { note, effective_date } = parseOrThrow(resignUserFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("users").select("*").eq("id", id).single();
  if (!before) throw new Error("User not found");

  const { data, error } = await supabase
    .from("users")
    .update({ is_active: false })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await applyDepartureDate(supabase, id, before.team_member_id, effective_date, "resigned");

  await logActivity({
    actor,
    module: "users",
    recordId: id,
    action: "resign",
    previousValue: before,
    newValue: data,
    reason: note || null,
  });

  revalidatePath("/organization/users");
  return data;
}

// Reassigns a non-Junior-Manager user's department. A Senior Manager's led
// team is kept in sync (its department_id normally mirrors theirs) so
// team-scoped pages/RLS reflect the move immediately. Junior Managers move
// via moveJuniorManagerTeam instead, since their department is derived from
// their team rather than stored directly against them alone.
export async function moveUserDepartment(id: string, departmentId: string) {
  const actor = await requireOrgManager();

  const supabase = await createClient();
  const { data: before } = await supabase.from("users").select("*").eq("id", id).single();
  if (!before) throw new Error("User not found");
  if (before.role === "junior_manager") {
    throw new Error("Move this Junior Manager's team instead — their department follows their team.");
  }

  const { data, error } = await supabase
    .from("users")
    .update({ department_id: departmentId })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  if (before.role === "senior_manager") {
    await supabase.from("teams").update({ department_id: departmentId }).eq("team_leader_id", id);
  }

  await logActivity({
    actor,
    module: "users",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/organization/users");
  revalidatePath("/organization/departments");
  revalidatePath("/team-tracker");
  return data;
}

// Reassigns a Junior Manager's login to a different team (and, since teams
// belong to departments, their department along with it) — updates the
// linked team_members row's team_id plus users.department_id to match.
export async function moveJuniorManagerTeam(id: string, teamId: string) {
  const actor = await requireOrgManager();

  const supabase = await createClient();
  const { data: user } = await supabase.from("users").select("*").eq("id", id).single();
  if (!user) throw new Error("User not found");
  if (user.role !== "junior_manager" || !user.team_member_id) {
    throw new Error("This user isn't a Junior Manager with a login.");
  }

  const { data: team } = await supabase.from("teams").select("id, department_id").eq("id", teamId).single();
  if (!team) throw new Error("Team not found");

  const { data: beforeMember } = await supabase
    .from("team_members")
    .select("*")
    .eq("id", user.team_member_id)
    .single();

  const { error: memberError } = await supabase
    .from("team_members")
    .update({ team_id: teamId })
    .eq("id", user.team_member_id);
  if (memberError) throw new Error(memberError.message);

  const { data, error } = await supabase
    .from("users")
    .update({ department_id: team.department_id })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "team_members",
    recordId: user.team_member_id,
    action: "update",
    previousValue: beforeMember,
    newValue: { ...beforeMember, team_id: teamId },
  });
  await logActivity({
    actor,
    module: "users",
    recordId: id,
    action: "update",
    previousValue: user,
    newValue: data,
  });

  revalidatePath("/organization/users");
  revalidatePath("/team-tracker");
  return data;
}

// Roster members with no login have no users row, so the user-level
// move/terminate/resign actions can't reach them — these are the org
// manager's equivalents, acting on the team_members row directly.
async function getLoginlessMember(teamMemberId: string) {
  const supabase = await createClient();
  const { data: member } = await supabase.from("team_members").select("*").eq("id", teamMemberId).single();
  if (!member) throw new Error("Junior Manager not found");
  const admin = createAdminClient();
  const { data: login } = await admin.from("users").select("id").eq("team_member_id", teamMemberId).maybeSingle();
  if (login) throw new Error("This Junior Manager has a login — manage them from the Users table above.");
  return { supabase, member };
}

export async function moveTeamMember(teamMemberId: string, teamId: string) {
  const actor = await requireOrgManager();
  const { supabase, member } = await getLoginlessMember(teamMemberId);

  const { data: team } = await supabase.from("teams").select("id").eq("id", teamId).single();
  if (!team) throw new Error("Team not found");

  const { data, error } = await supabase
    .from("team_members")
    .update({ team_id: teamId })
    .eq("id", teamMemberId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "team_members",
    recordId: teamMemberId,
    action: "update",
    previousValue: member,
    newValue: data,
  });

  revalidatePath("/organization/users");
  revalidatePath("/team-tracker");
  return data;
}

async function endTeamMembership(
  teamMemberId: string,
  action: "archive" | "resign",
  reason: string | null,
  effectiveDate: string,
) {
  const actor = await requireOrgManager();
  const { supabase, member } = await getLoginlessMember(teamMemberId);

  const { data, error } = await supabase
    .from("team_members")
    .update({
      is_active: false,
      left_at: effectiveDate,
      separation_type: action === "archive" ? "terminated" : "resigned",
    })
    .eq("id", teamMemberId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "team_members",
    recordId: teamMemberId,
    action,
    previousValue: member,
    newValue: data,
    reason,
  });

  revalidatePath("/organization/users");
  revalidatePath("/team-tracker");
  return data;
}

// Permanently removes a roster Junior Manager with no login, along with
// everything tied to them (the same cascade a user delete does). Service
// role because org managers have no direct DELETE on team_members.
export async function deleteTeamMember(teamMemberId: string) {
  const actor = await requireOrgManager();
  const supabase = await createClient();
  const { data: member } = await supabase.from("team_members").select("*").eq("id", teamMemberId).single();
  if (!member) throw new Error("Junior Manager not found");

  // A removed Junior Manager may still have a login; delete that too so no
  // orphaned account is left able to sign in.
  const admin = createAdminClient();
  const { data: login } = await admin.from("users").select("id").eq("team_member_id", teamMemberId).maybeSingle();

  const { error } = await admin.from("team_members").delete().eq("id", teamMemberId);
  if (error) throw new Error(error.message);
  if (login) {
    await admin.from("users").delete().eq("id", login.id);
    await admin.auth.admin.deleteUser(login.id);
  }

  await logActivity({ actor, module: "team_members", recordId: teamMemberId, action: "delete", previousValue: member });

  revalidatePath("/organization/users");
  revalidatePath("/team-tracker");
  revalidatePath("/dashboard");
}

// Brings a removed roster Junior Manager back onto their team. Works for
// loginless members and for members whose login is still active (an SM
// removed them from the roster); a disabled login is restored from the
// Users table, which also reactivates the roster row.
export async function reactivateTeamMember(teamMemberId: string) {
  const actor = await requireOrgManager();
  const supabase = await createClient();
  const { data: member } = await supabase.from("team_members").select("*").eq("id", teamMemberId).single();
  if (!member) throw new Error("Junior Manager not found");

  const admin = createAdminClient();
  const { data: login } = await admin
    .from("users")
    .select("id, is_active")
    .eq("team_member_id", teamMemberId)
    .maybeSingle();
  if (login && !login.is_active) throw new Error("Their login is disabled. Use Restore in the Users table above.");

  const { data, error } = await supabase
    .from("team_members")
    .update({ is_active: true, left_at: null, separation_type: null })
    .eq("id", teamMemberId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "team_members",
    recordId: teamMemberId,
    action: "restore",
    previousValue: member,
    newValue: data,
  });

  revalidatePath("/organization/users");
  revalidatePath("/team-tracker");
  revalidatePath("/dashboard");
  return data;
}

export async function terminateTeamMember(teamMemberId: string, values: unknown) {
  const { reason, effective_date } = parseOrThrow(terminateUserFormSchema, values);
  return endTeamMembership(teamMemberId, "archive", reason, effective_date);
}

export async function resignTeamMember(teamMemberId: string, values: unknown) {
  const { note, effective_date } = parseOrThrow(resignUserFormSchema, values);
  return endTeamMembership(teamMemberId, "resign", note || null, effective_date);
}

// Test / out-of-entity accounts stay usable but are left out of the
// membership growth chart and breakdown. A Junior Manager's roster row is
// flagged along with their login so they aren't counted via either side.
export async function setExcludedFromGrowth(userId: string, excluded: boolean) {
  const actor = await requireOrgManager();
  const supabase = await createClient();
  const { data: before } = await supabase.from("users").select("*").eq("id", userId).single();
  if (!before) throw new Error("User not found");

  const { data, error } = await supabase
    .from("users")
    .update({ exclude_from_growth: excluded })
    .eq("id", userId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  if (before.team_member_id) {
    await supabase.from("team_members").update({ exclude_from_growth: excluded }).eq("id", before.team_member_id);
  }

  await logActivity({ actor, module: "users", recordId: userId, action: "update", previousValue: before, newValue: data });

  revalidatePath("/organization/users");
  revalidatePath("/dashboard");
  revalidatePath("/membership-growth");
  return data;
}

// Same for a roster Junior Manager who has no login.
export async function setMemberExcludedFromGrowth(teamMemberId: string, excluded: boolean) {
  const actor = await requireOrgManager();
  const { supabase, member } = await getLoginlessMember(teamMemberId);
  const { data, error } = await supabase
    .from("team_members")
    .update({ exclude_from_growth: excluded })
    .eq("id", teamMemberId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "team_members", recordId: teamMemberId, action: "update", previousValue: member, newValue: data });

  revalidatePath("/organization/users");
  revalidatePath("/dashboard");
  revalidatePath("/membership-growth");
  return data;
}

export async function setUserActive(id: string, isActive: boolean) {
  const actor = await requireOrgManager();

  const supabase = await createClient();
  const { data: before } = await supabase.from("users").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("users")
    .update(isActive ? { is_active: true, separation_type: null } : { is_active: false })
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
