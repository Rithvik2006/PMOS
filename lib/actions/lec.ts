"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole, requireUser, requireOrgManager } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { lecPhaseFormSchema } from "@/lib/validation/lec";
import { parseOrThrow } from "@/lib/validation/parse";

function toPatch(values: ReturnType<typeof lecPhaseFormSchema.parse>) {
  return {
    department_id: values.department_id,
    phase_name: values.phase_name,
    phase_order: values.phase_order,
    vp_mb_instructions: values.vp_mb_instructions || null,
    tl_gb_instructions: values.tl_gb_instructions || null,
    instructions: values.instructions || null,
    resources: values.resources || null,
  };
}

export async function createLecPhase(values: unknown) {
  const actor = await requireRole("administrator", "pm_manager");
  const parsed = parseOrThrow(lecPhaseFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase.from("lec_phases").insert(toPatch(parsed)).select().single();

  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "lec_phases", recordId: data.id, action: "create", newValue: data });

  revalidatePath("/lec-phases");
  revalidatePath("/lec");
  return data;
}

export async function updateLecPhase(id: string, values: unknown) {
  const actor = await requireRole("administrator", "pm_manager");
  const parsed = parseOrThrow(lecPhaseFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("lec_phases").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("lec_phases")
    .update(toPatch(parsed))
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "lec_phases",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/lec-phases");
  revalidatePath("/lec");
  return data;
}

export async function setLecPhaseActive(id: string, isActive: boolean) {
  const actor = await requireRole("administrator", "pm_manager");

  const supabase = await createClient();
  const { data: before } = await supabase.from("lec_phases").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("lec_phases")
    .update({ is_active: isActive })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "lec_phases",
    recordId: id,
    action: isActive ? "restore" : "archive",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/lec-phases");
  return data;
}

// Senior Manager ticks off a LEC phase for their own team.
export async function toggleLecImplementation(lecPhaseId: string, isCompleted: boolean) {
  const actor = await requireUser();
  if (actor.role !== "senior_manager") {
    throw new Error("Only a Senior Manager can update their own team's LEC implementation");
  }

  const supabase = await createClient();
  const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", actor.id).single();
  if (!team) throw new Error("No team found");

  const { data: existing } = await supabase
    .from("lec_implementation")
    .select("*")
    .eq("team_id", team.id)
    .eq("lec_phase_id", lecPhaseId)
    .maybeSingle();

  const patch = {
    is_completed: isCompleted,
    completed_by: isCompleted ? actor.id : null,
    completed_at: isCompleted ? new Date().toISOString() : null,
  };

  const { data, error } = existing
    ? await supabase.from("lec_implementation").update(patch).eq("id", existing.id).select().single()
    : await supabase
        .from("lec_implementation")
        .insert({ team_id: team.id, lec_phase_id: lecPhaseId, ...patch })
        .select()
        .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "lec_implementation",
    recordId: data.id,
    action: existing ? "update" : "create",
    previousValue: existing ?? null,
    newValue: data,
  });

  revalidatePath("/lec");
  return data;
}

// Administrator/PM Manager/LCP overwrite a Team Leader's LEC checklist
// entry directly. A reason is required whenever a prior entry exists
// (i.e. the Team Leader already made a call on this phase), and is
// recorded on the activity log.
export async function overrideLecImplementation(
  teamId: string,
  lecPhaseId: string,
  isCompleted: boolean,
  overrideReason: string,
) {
  const actor = await requireOrgManager();

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("lec_implementation")
    .select("*")
    .eq("team_id", teamId)
    .eq("lec_phase_id", lecPhaseId)
    .maybeSingle();

  if (existing && !overrideReason.trim()) {
    throw new Error("A reason is required to overwrite a Team Leader's entry.");
  }

  const patch = {
    is_completed: isCompleted,
    completed_by: isCompleted ? actor.id : null,
    completed_at: isCompleted ? new Date().toISOString() : null,
  };

  const { data, error } = existing
    ? await supabase.from("lec_implementation").update(patch).eq("id", existing.id).select().single()
    : await supabase
        .from("lec_implementation")
        .insert({ team_id: teamId, lec_phase_id: lecPhaseId, ...patch })
        .select()
        .single();

  if (error) throw new Error(error.message);

  const { data: team } = await supabase.from("teams").select("team_leader_id").eq("id", teamId).single();

  await logActivity({
    actor,
    module: "lec_implementation",
    recordId: data.id,
    action: existing ? "update" : "create",
    previousValue: existing ?? null,
    newValue: data,
    reason: existing ? overrideReason : null,
    teamLeaderId: team?.team_leader_id ?? null,
  });

  revalidatePath("/lec");
  return data;
}
