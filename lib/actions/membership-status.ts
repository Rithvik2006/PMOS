"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser, isOrgManager } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { membershipStatusFormSchema } from "@/lib/validation/membership-status";
import { parseOrThrow } from "@/lib/validation/parse";

// Upserts the current-period membership status for a Junior Manager.
// RLS scopes writes to the actor's own team (or admin/pm_manager/lcp).
// When an org role (admin/pm_manager/lcp) overwrites an entry the Senior
// Manager already made, a reason is required and recorded on the
// activity log for accountability.
export async function upsertMembershipStatus(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(membershipStatusFormSchema, values);

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("membership_status")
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
        .from("membership_status")
        .update({ status: parsed.status, remarks: parsed.remarks })
        .eq("id", existing.id)
        .select()
        .single()
    : await supabase
        .from("membership_status")
        .insert({
          team_member_id: parsed.team_member_id,
          period: parsed.period,
          status: parsed.status,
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
    module: "membership_status",
    recordId: data.id,
    action: existing ? "update" : "create",
    previousValue: existing ?? null,
    newValue: data,
    reason: isOverride ? parsed.override_reason : null,
    teamLeaderId,
  });

  revalidatePath("/membership-status");
  return data;
}
