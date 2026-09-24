"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { teamBuildingFormSchema } from "@/lib/validation/team-building";
import { parseOrThrow } from "@/lib/validation/parse";

function toPatch(values: ReturnType<typeof teamBuildingFormSchema.parse>) {
  return {
    team_name: values.team_name || null,
    team_song: values.team_song || null,
    team_values: values.team_values || null,
    team_goals: values.team_goals || null,
    vision: values.vision || null,
    mission: values.mission || null,
    team_picture_url: values.team_picture_url || null,
  };
}

// Upserts a team's building profile. A Senior Manager edits their own team
// (no team_id needed); an Administrator/PM Manager/LCP/Vice President can
// override any team they can see via RLS, passing team_id explicitly and a
// reason when overwriting an existing profile.
export async function upsertTeamBuilding(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(teamBuildingFormSchema, values);

  const supabase = await createClient();

  let teamId = parsed.team_id;
  if (actor.role === "senior_manager") {
    const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", actor.id).single();
    if (!team) throw new Error("No team found");
    teamId = team.id;
  } else if (!teamId) {
    throw new Error("team_id is required when editing on behalf of a team");
  }

  const { data: existing } = await supabase
    .from("team_building")
    .select("*")
    .eq("team_id", teamId)
    .maybeSingle();

  const isOverride = actor.role !== "senior_manager" && !!existing;
  if (isOverride && !parsed.override_reason) {
    throw new Error("A reason is required when overriding a Team Leader's team building profile");
  }

  const { data, error } = existing
    ? await supabase.from("team_building").update(toPatch(parsed)).eq("id", existing.id).select().single()
    : await supabase
        .from("team_building")
        .insert({ team_id: teamId, ...toPatch(parsed) })
        .select()
        .single();

  if (error) throw new Error(error.message);

  const { data: team } = await supabase.from("teams").select("team_leader_id").eq("id", teamId).single();

  await logActivity({
    actor,
    module: "team_building",
    recordId: data.id,
    action: existing ? "update" : "create",
    previousValue: existing ?? null,
    newValue: data,
    teamLeaderId: team?.team_leader_id,
    reason: isOverride ? parsed.override_reason : null,
  });

  revalidatePath("/team-building");
  revalidatePath(`/team-tracker/${teamId}`);
  return data;
}
