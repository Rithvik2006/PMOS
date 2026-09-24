"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser, isOrgManager } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { teamMemberFormSchema, jmLoginFormSchema } from "@/lib/validation/team-member";
import type { Tables } from "@/lib/types/database.types";
import { parseOrThrow } from "@/lib/validation/parse";

async function getOwnTeamId(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const { data, error } = await supabase
    .from("teams")
    .select("id")
    .eq("team_leader_id", userId)
    .single();
  if (error || !data) throw new Error("No team found for this Senior Manager");
  return data.id;
}

export async function createTeamMember(values: unknown) {
  const actor = await requireUser();
  if (actor.role !== "senior_manager") {
    throw new Error("Only a Senior Manager can add members to their own team");
  }
  const parsed = parseOrThrow(teamMemberFormSchema, values);

  const supabase = await createClient();
  const teamId = await getOwnTeamId(supabase, actor.id);

  const { data, error } = await supabase
    .from("team_members")
    .insert({
      team_id: teamId,
      full_name: parsed.full_name,
      email: parsed.email || null,
      phone: parsed.phone || null,
      membership_status: parsed.membership_status,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "team_members",
    recordId: data.id,
    action: "create",
    newValue: data,
  });

  revalidatePath("/sm/team");
  return data;
}

export async function updateTeamMember(id: string, values: unknown) {
  const actor = await requireUser();
  if (actor.role !== "senior_manager") {
    throw new Error("Only a Senior Manager can edit their own team's members");
  }
  const parsed = parseOrThrow(teamMemberFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("team_members").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("team_members")
    .update({
      full_name: parsed.full_name,
      email: parsed.email || null,
      phone: parsed.phone || null,
      membership_status: parsed.membership_status,
    })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "team_members",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/sm/team");
  return data;
}

export type CreateJmLoginResult = { data: Tables<"users"> } | { error: string };

// Creates a login for an existing Junior Manager (team_members row), scoped
// so only the Senior Manager who owns that team (or an org manager) can
// grant it. Uses the service-role client for the auth user + users insert,
// same pattern as createUser() — the actor's own role check below is the
// real gate, RLS on `users` would otherwise reject a senior_manager insert.
//
// Returns a { error } result instead of throwing. This action calls
// revalidatePath, which folds a fresh render of /sm/team into the action's
// own response — and in this Next.js version, ANY thrown error here (even a
// deliberate `throw new Error("friendly message")`) gets replaced by the
// framework with an opaque, digest-only "Minified React error #441" on the
// client, hiding the real message. Modeling failures as a return value
// sidesteps that transport entirely — see the framework's own guidance in
// node_modules/next/dist/docs/01-app/01-getting-started/10-error-handling.md
// ("avoid using try/catch blocks and throw errors — model expected errors
// as return values"). Confirmed by reproducing the exact masked error
// locally against a production build before this change.
export async function createJuniorManagerLogin(
  teamMemberId: string,
  values: unknown,
): Promise<CreateJmLoginResult> {
  const actor = await requireUser();
  const parsed = parseOrThrow(jmLoginFormSchema, values);

  const supabase = await createClient();
  const { data: member, error: memberError } = await supabase
    .from("team_members")
    .select("*, team:teams(id, team_leader_id, department_id)")
    .eq("id", teamMemberId)
    .single();
  if (memberError || !member) return { error: "Junior Manager not found" };

  const isOwnTeam = actor.role === "senior_manager" && member.team?.team_leader_id === actor.id;
  if (!isOwnTeam && !isOrgManager(actor)) {
    return { error: "Only the Senior Manager of this team can create a Junior Manager login" };
  }
  if (!member.team) return { error: "This Junior Manager has no team" };

  const admin = createAdminClient();
  const { data: existingLogin } = await admin
    .from("users")
    .select("id")
    .eq("team_member_id", teamMemberId)
    .maybeSingle();
  if (existingLogin) return { error: "This Junior Manager already has a login" };

  let created: Awaited<ReturnType<typeof admin.auth.admin.createUser>>["data"];
  try {
    const { data, error: createError } = await admin.auth.admin.createUser({
      email: parsed.email,
      password: parsed.password,
      email_confirm: true,
    });
    if (createError || !data.user) {
      return { error: createError?.message ?? "Failed to create login credentials" };
    }
    created = data;
  } catch (e) {
    console.error("createJuniorManagerLogin: createUser failed unexpectedly:", e);
    return { error: "Something went wrong creating this login. Please try again." };
  }

  const { data: newUser, error: insertError } = await admin
    .from("users")
    .insert({
      id: created.user!.id,
      email: parsed.email,
      full_name: member.full_name,
      role: "junior_manager",
      department_id: member.team.department_id,
      team_member_id: member.id,
      must_change_password: true,
    })
    .select()
    .single();

  if (insertError) {
    await admin.auth.admin.deleteUser(created.user!.id);
    return { error: insertError.message };
  }

  await logActivity({
    actor,
    module: "users",
    recordId: newUser.id,
    action: "create",
    newValue: newUser,
  });

  revalidatePath("/sm/team");
  return { data: newUser };
}

export async function setTeamMemberActive(id: string, isActive: boolean) {
  const actor = await requireUser();
  if (actor.role !== "senior_manager") {
    throw new Error("Only a Senior Manager can remove their own team's members");
  }

  const supabase = await createClient();
  const { data: before } = await supabase.from("team_members").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("team_members")
    .update({ is_active: isActive, left_at: isActive ? null : new Date().toISOString().slice(0, 10) })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "team_members",
    recordId: id,
    action: isActive ? "restore" : "archive",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/sm/team");
  return data;
}
