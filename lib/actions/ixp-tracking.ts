"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser, isOrgManager } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { ixpTrackingFormSchema } from "@/lib/validation/ixp-tracking";
import { parseOrThrow } from "@/lib/validation/parse";

// Upserts the (single, current) iXP interest row for a Junior Manager.
// RLS scopes writes to the actor's own team (or admin/pm_manager/lcp).
// Org roles overwriting a Senior Manager's existing entry must supply a
// reason, recorded on the activity log.
export async function upsertIxpTracking(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(ixpTrackingFormSchema, values);
  const programType = parsed.interest === "no" ? null : parsed.program_type;

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("ixp_tracking")
    .select("*")
    .eq("team_member_id", parsed.team_member_id)
    .maybeSingle();

  const isOverride = !!existing && isOrgManager(actor);
  if (isOverride && !parsed.override_reason) {
    throw new Error("A reason is required to overwrite a Team Leader's entry.");
  }

  const { data, error } = existing
    ? await supabase
        .from("ixp_tracking")
        .update({ interest: parsed.interest, program_type: programType })
        .eq("id", existing.id)
        .select()
        .single()
    : await supabase
        .from("ixp_tracking")
        .insert({
          team_member_id: parsed.team_member_id,
          interest: parsed.interest,
          program_type: programType,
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
    module: "ixp_tracking",
    recordId: data.id,
    action: existing ? "update" : "create",
    previousValue: existing ?? null,
    newValue: data,
    reason: isOverride ? parsed.override_reason : null,
    teamLeaderId,
  });

  revalidatePath("/ixp");
  return data;
}
