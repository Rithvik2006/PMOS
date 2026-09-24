"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser, isOrgManager } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { leadershipTrackingFormSchema } from "@/lib/validation/leadership-tracking";
import { parseOrThrow } from "@/lib/validation/parse";

// Upserts the current-period leadership stage for a Junior Manager.
// RLS scopes writes to the actor's own team (or admin/pm_manager/lcp).
// Org roles overwriting a Senior Manager's existing entry must supply a
// reason, recorded on the activity log.
export async function upsertLeadershipTracking(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(leadershipTrackingFormSchema, values);

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("leadership_tracking")
    .select("*")
    .eq("team_member_id", parsed.team_member_id)
    .eq("period", parsed.period)
    .maybeSingle();

  const isOverride = !!existing && isOrgManager(actor);
  if (isOverride && !parsed.override_reason) {
    throw new Error("A reason is required to overwrite a Team Leader's entry.");
  }

  const { data, error } = existing
    ? await supabase
        .from("leadership_tracking")
        .update({ stage: parsed.stage, remarks: parsed.remarks })
        .eq("id", existing.id)
        .select()
        .single()
    : await supabase
        .from("leadership_tracking")
        .insert({
          team_member_id: parsed.team_member_id,
          period: parsed.period,
          stage: parsed.stage,
          remarks: parsed.remarks,
        })
        .select()
        .single();

  if (error) throw new Error(error.message);

  let teamLeaderId: string | null = null;
  if (isOverride) {
    const { data: tm } = await supabase
      .from("team_members")
      .select("team_id, teams(team_leader_id)")
      .eq("id", parsed.team_member_id)
      .single();
    teamLeaderId = (tm?.teams as { team_leader_id: string } | null)?.team_leader_id ?? null;
  }

  await logActivity({
    actor,
    module: "leadership_tracking",
    recordId: data.id,
    action: existing ? "update" : "create",
    previousValue: existing ?? null,
    newValue: data,
    reason: isOverride ? parsed.override_reason : null,
    teamLeaderId,
  });

  revalidatePath("/leadership");
  return data;
}
