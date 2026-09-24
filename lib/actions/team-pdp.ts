"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import {
  teamPdpFormSchema,
  teamPdpActionStepFormSchema,
  quarterProgressNotesFormSchema,
} from "@/lib/validation/team-pdp";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database.types";
import { parseOrThrow } from "@/lib/validation/parse";

type SB = SupabaseClient<Database>;

// Resolves the owning team leader (+team id) for a Junior Manager, so org
// managers overriding on a Team Leader's behalf get correctly attributed
// activity-log entries and the team-tracker page revalidates too.
async function teamOfMember(supabase: SB, teamMemberId: string) {
  const { data } = await supabase
    .from("team_members")
    .select("team_id, teams!inner(team_leader_id)")
    .eq("id", teamMemberId)
    .single();
  return data
    ? { teamId: data.team_id, teamLeaderId: (data.teams as unknown as { team_leader_id: string }).team_leader_id }
    : null;
}

async function teamOfQuarter(supabase: SB, quarterId: string) {
  const { data } = await supabase
    .from("team_pdp_quarters")
    .select("team_pdp_id, team_pdps!inner(team_member_id)")
    .eq("id", quarterId)
    .single();
  if (!data) return null;
  const teamMemberId = (data.team_pdps as unknown as { team_member_id: string }).team_member_id;
  return teamOfMember(supabase, teamMemberId);
}

// Senior Manager adds one of up to 2 PDPs for a Junior Manager on their team;
// an Administrator/PM Manager/LCP/Vice President can do the same on a Team
// Leader's behalf (RLS enforces the actual scoping). Creating a PDP also
// creates its 2 quarter containers up front (teams run a 2-quarter/6-month
// term), so action steps always have a quarter to attach to.
export async function createTeamPdp(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(teamPdpFormSchema, values);

  const supabase = await createClient();
  const { count } = await supabase
    .from("team_pdps")
    .select("id", { count: "exact", head: true })
    .eq("team_member_id", parsed.team_member_id)
    .eq("is_active", true);

  if ((count ?? 0) >= 2) {
    throw new Error("This Junior Manager already has 2 active PDPs.");
  }

  const { data, error } = await supabase
    .from("team_pdps")
    .insert({
      team_member_id: parsed.team_member_id,
      pdp_name: parsed.pdp_name,
      is_custom: parsed.is_custom,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  const { error: quartersError } = await supabase
    .from("team_pdp_quarters")
    .insert([1, 2].map((quarter) => ({ team_pdp_id: data.id, quarter })));
  if (quartersError) throw new Error(quartersError.message);

  const team = await teamOfMember(supabase, parsed.team_member_id);
  await logActivity({
    actor,
    module: "team_pdps",
    recordId: data.id,
    action: "create",
    newValue: data,
    teamLeaderId: team?.teamLeaderId,
  });

  revalidatePath("/team-pdp");
  if (team) revalidatePath(`/team-tracker/${team.teamId}`);
  return data;
}

export async function removeTeamPdp(id: string) {
  const actor = await requireUser();

  const supabase = await createClient();
  const { data: before } = await supabase.from("team_pdps").select("*").eq("id", id).single();
  if (!before) throw new Error("PDP not found");

  const { data, error } = await supabase
    .from("team_pdps")
    .update({ is_active: false })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  const team = await teamOfMember(supabase, before.team_member_id);
  await logActivity({
    actor,
    module: "team_pdps",
    recordId: id,
    action: "archive",
    previousValue: before,
    newValue: data,
    teamLeaderId: team?.teamLeaderId,
  });

  revalidatePath("/team-pdp");
  if (team) revalidatePath(`/team-tracker/${team.teamId}`);
  return data;
}

export async function addActionStep(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(teamPdpActionStepFormSchema, values);

  const supabase = await createClient();
  const { count } = await supabase
    .from("team_pdp_action_steps")
    .select("id", { count: "exact", head: true })
    .eq("team_pdp_quarter_id", parsed.team_pdp_quarter_id);

  const { data, error } = await supabase
    .from("team_pdp_action_steps")
    .insert({
      team_pdp_quarter_id: parsed.team_pdp_quarter_id,
      step_text: parsed.step_text,
      kpi: parsed.kpi || null,
      measure_of_success: parsed.measure_of_success || null,
      is_completed: parsed.is_completed,
      step_order: count ?? 0,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  const team = await teamOfQuarter(supabase, parsed.team_pdp_quarter_id);
  await logActivity({
    actor,
    module: "team_pdp_action_steps",
    recordId: data.id,
    action: "create",
    newValue: data,
    teamLeaderId: team?.teamLeaderId,
  });

  revalidatePath("/team-pdp");
  if (team) revalidatePath(`/team-tracker/${team.teamId}`);
  return data;
}

export async function updateActionStep(id: string, values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(teamPdpActionStepFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("team_pdp_action_steps").select("*").eq("id", id).single();
  if (!before) throw new Error("Action step not found");

  const isOverride = actor.role !== "senior_manager";
  if (isOverride && !parsed.override_reason) {
    throw new Error("A reason is required when overriding a Team Leader's action step");
  }

  const { data, error } = await supabase
    .from("team_pdp_action_steps")
    .update({
      step_text: parsed.step_text,
      kpi: parsed.kpi || null,
      measure_of_success: parsed.measure_of_success || null,
      is_completed: parsed.is_completed,
    })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  const team = await teamOfQuarter(supabase, before.team_pdp_quarter_id);
  await logActivity({
    actor,
    module: "team_pdp_action_steps",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
    teamLeaderId: team?.teamLeaderId,
    reason: isOverride ? parsed.override_reason : null,
  });

  revalidatePath("/team-pdp");
  if (team) revalidatePath(`/team-tracker/${team.teamId}`);
  return data;
}

export async function toggleActionStepCompleted(id: string, isCompleted: boolean) {
  const actor = await requireUser();

  const supabase = await createClient();
  const { data: before } = await supabase.from("team_pdp_action_steps").select("*").eq("id", id).single();
  if (!before) throw new Error("Action step not found");

  const { data, error } = await supabase
    .from("team_pdp_action_steps")
    .update({ is_completed: isCompleted })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  const team = await teamOfQuarter(supabase, before.team_pdp_quarter_id);
  await logActivity({
    actor,
    module: "team_pdp_action_steps",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
    teamLeaderId: team?.teamLeaderId,
  });

  revalidatePath("/team-pdp");
  if (team) revalidatePath(`/team-tracker/${team.teamId}`);
  return data;
}

export async function removeActionStep(id: string) {
  const actor = await requireUser();

  const supabase = await createClient();
  const { data: before } = await supabase.from("team_pdp_action_steps").select("*").eq("id", id).single();
  if (!before) throw new Error("Action step not found");

  const { error } = await supabase.from("team_pdp_action_steps").delete().eq("id", id);
  if (error) throw new Error(error.message);

  const team = await teamOfQuarter(supabase, before.team_pdp_quarter_id);
  await logActivity({
    actor,
    module: "team_pdp_action_steps",
    recordId: id,
    action: "delete",
    previousValue: before,
    teamLeaderId: team?.teamLeaderId,
  });

  revalidatePath("/team-pdp");
  if (team) revalidatePath(`/team-tracker/${team.teamId}`);
}

export async function updateQuarterProgressNotes(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(quarterProgressNotesFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("team_pdp_quarters")
    .select("*")
    .eq("id", parsed.team_pdp_quarter_id)
    .single();

  const isOverride = actor.role !== "senior_manager" && !!before?.progress_notes;
  if (isOverride && !parsed.override_reason) {
    throw new Error("A reason is required when overriding a Team Leader's progress notes");
  }

  const { data, error } = await supabase
    .from("team_pdp_quarters")
    .update({ progress_notes: parsed.progress_notes || null })
    .eq("id", parsed.team_pdp_quarter_id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  const team = await teamOfQuarter(supabase, parsed.team_pdp_quarter_id);
  await logActivity({
    actor,
    module: "team_pdp_quarters",
    recordId: parsed.team_pdp_quarter_id,
    action: "update",
    previousValue: before,
    newValue: data,
    teamLeaderId: team?.teamLeaderId,
    reason: isOverride ? parsed.override_reason : null,
  });

  revalidatePath("/team-pdp");
  if (team) revalidatePath(`/team-tracker/${team.teamId}`);
  return data;
}
