"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { teamMemberFormSchema, jmLoginFormSchema } from "@/lib/validation/team-member";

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
  const parsed = teamMemberFormSchema.parse(values);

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
  const parsed = teamMemberFormSchema.parse(values);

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

// Creates a login for an existing Junior Manager (team_members row), scoped
// so only the Senior Manager who owns that team (or an org manager) can
// grant it. Uses the service-role client for the auth user + users insert,
// same pattern as createUser() — the actor's own role check below is the
// real gate, RLS on `users` would otherwise reject a senior_manager insert.
export async function createJuniorManagerLogin(teamMemberId: string, values: unknown) {
  const actor = await requireUser();
  const parsed = jmLoginFormSchema.parse(values);

  const supabase = await createClient();
  const { data: member, error: memberError } = await supabase
    .from("team_members")
    .select("*, team:teams(id, team_leader_id, department_id)")
    .eq("id", teamMemberId)
    .single();
  if (memberError || !member) throw new Error("Junior Manager not found");

  const isOwnTeam = actor.role === "senior_manager" && member.team?.team_leader_id === actor.id;
  const isOrgManager = actor.role === "administrator" || actor.role === "lcp" || actor.role === "pm_manager";
  if (!isOwnTeam && !isOrgManager) {
    throw new Error("Only the Senior Manager of this team can create a Junior Manager login");
  }
  if (!member.team) throw new Error("This Junior Manager has no team");

  const admin = createAdminClient();
  const { data: existingLogin } = await admin
    .from("users")
    .select("id")
    .eq("team_member_id", teamMemberId)
    .maybeSingle();
  if (existingLogin) throw new Error("This Junior Manager already has a login");

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: parsed.email,
    password: parsed.password,
    email_confirm: true,
  });
  if (createError || !created.user) {
    throw new Error(createError?.message ?? "Failed to create login credentials");
  }

  const { data: newUser, error: insertError } = await admin
    .from("users")
    .insert({
      id: created.user.id,
      email: parsed.email,
      full_name: member.full_name,
      role: "junior_manager",
      department_id: member.team.department_id,
      team_member_id: member.id,
    })
    .select()
    .single();

  if (insertError) {
    await admin.auth.admin.deleteUser(created.user.id);
    throw new Error(insertError.message);
  }

  await logActivity({
    actor,
    module: "users",
    recordId: newUser.id,
    action: "create",
    newValue: newUser,
  });

  revalidatePath("/sm/team");
  return newUser;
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
