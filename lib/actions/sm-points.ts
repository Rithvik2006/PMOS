"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { smPointRuleFormSchema, smAwardPointsFormSchema } from "@/lib/validation/sm-points";
import { parseOrThrow } from "@/lib/validation/parse";

// Senior Managers' own unofficial points. Everything here is scoped to the
// caller's team and is intentionally NOT connected to Rewards & Recognition.

async function getOwnTeamId() {
  const actor = await requireRole("senior_manager");
  const supabase = await createClient();
  const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", actor.id).single();
  if (!team) throw new Error("No team found for this Senior Manager");
  return { actor, supabase, teamId: team.id };
}

export async function createSmPointRule(values: unknown) {
  const parsed = parseOrThrow(smPointRuleFormSchema, values);
  const { actor, supabase, teamId } = await getOwnTeamId();
  const { error } = await supabase
    .from("sm_point_rules")
    .insert({ team_id: teamId, name: parsed.name, points: Number(parsed.points), created_by: actor.id });
  if (error) throw new Error(error.message);
  revalidatePath("/team-points");
}

export async function updateSmPointRule(id: string, values: unknown) {
  const parsed = parseOrThrow(smPointRuleFormSchema, values);
  const { supabase } = await getOwnTeamId();
  const { error } = await supabase
    .from("sm_point_rules")
    .update({ name: parsed.name, points: Number(parsed.points) })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/team-points");
}

export async function setSmPointRuleActive(id: string, isActive: boolean) {
  const { supabase } = await getOwnTeamId();
  const { error } = await supabase.from("sm_point_rules").update({ is_active: isActive }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/team-points");
}

// Past awards keep their own label/points snapshot, so deleting a rule
// doesn't change anyone's total.
export async function deleteSmPointRule(id: string) {
  const { supabase } = await getOwnTeamId();
  const { error } = await supabase.from("sm_point_rules").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/team-points");
}

export async function awardSmPoints(values: unknown) {
  const parsed = parseOrThrow(smAwardPointsFormSchema, values);
  const { actor, supabase, teamId } = await getOwnTeamId();

  let label: string;
  let points: number;
  if (parsed.rule_id) {
    const { data: rule } = await supabase
      .from("sm_point_rules")
      .select("name, points")
      .eq("id", parsed.rule_id)
      .eq("team_id", teamId)
      .single();
    if (!rule) throw new Error("That rule no longer exists");
    label = rule.name;
    points = rule.points;
  } else {
    if (!parsed.label) throw new Error("Give this one-off a label");
    if (parsed.points === undefined) throw new Error("Enter the points");
    label = parsed.label;
    points = Number(parsed.points);
  }

  const { data: members } = await supabase
    .from("team_members")
    .select("id")
    .eq("team_id", teamId)
    .eq("is_active", true)
    .in("id", parsed.team_member_ids);
  if ((members ?? []).length !== parsed.team_member_ids.length) {
    throw new Error("One or more of those Junior Managers aren't on your team");
  }

  const { error } = await supabase.from("sm_point_entries").insert(
    parsed.team_member_ids.map((team_member_id) => ({
      team_id: teamId,
      team_member_id,
      rule_id: parsed.rule_id,
      label,
      points,
      note: parsed.note || null,
      awarded_on: parsed.awarded_on,
      created_by: actor.id,
    })),
  );
  if (error) throw new Error(error.message);
  revalidatePath("/team-points");
}

export async function deleteSmPointEntry(id: string) {
  const { supabase } = await getOwnTeamId();
  const { error } = await supabase.from("sm_point_entries").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/team-points");
}
