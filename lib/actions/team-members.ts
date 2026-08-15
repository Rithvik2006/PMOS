"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { teamMemberFormSchema } from "@/lib/validation/team-member";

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
