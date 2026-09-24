"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { createNotification } from "@/lib/notifications";
import { auditReviewFormSchema } from "@/lib/validation/audit-review";
import { parseOrThrow } from "@/lib/validation/parse";

const REVIEWER_ROLES = ["administrator", "pm_manager", "vice_president", "lcp"] as const;

// Initial review: an org manager passes or fails a Senior Manager's audit
// submission. A fail reopens the submission for correction — the SM can
// then resubmit as a new version (handled by submitAuditSubmission).
export async function reviewAuditSubmission(submissionId: string, values: unknown) {
  const actor = await requireRole(...REVIEWER_ROLES);
  const parsed = parseOrThrow(auditReviewFormSchema, values);

  const supabase = await createClient();
  const { data: submission, error: submissionError } = await supabase
    .from("audit_submissions")
    .select("*")
    .eq("id", submissionId)
    .single();
  if (submissionError) throw new Error(submissionError.message);

  const { data: existing } = await supabase
    .from("audit_results")
    .select("*")
    .eq("audit_submission_id", submissionId)
    .maybeSingle();

  const patch = {
    audit_submission_id: submissionId,
    initial_result: parsed.result,
    initial_remarks: parsed.remarks,
    initial_reviewed_by: actor.id,
    initial_reviewed_at: new Date().toISOString(),
  };

  const { data: result, error: resultError } = existing
    ? await supabase.from("audit_results").update(patch).eq("id", existing.id).select().single()
    : await supabase.from("audit_results").insert(patch).select().single();
  if (resultError) throw new Error(resultError.message);

  if (parsed.result === "fail") {
    const { error } = await supabase
      .from("audit_submissions")
      .update({ status: "correction_required" })
      .eq("id", submissionId);
    if (error) throw new Error(error.message);

    await createNotification({
      recipientUserId: submission.team_leader_id,
      title: "Audit correction required",
      body: parsed.remarks ?? "Your audit submission needs corrections before it can pass.",
      linkUrl: `/audits/${submission.audit_cycle_id}`,
    });
  } else if (submission.status === "correction_required" || submission.status === "resubmitted") {
    // Correcting an earlier mistaken fail (or a genuine resubmission) back
    // to a pass — clear the "needs correction" flag this submission was
    // left with, so the status shown at the top of this page (and
    // everywhere else that reads audit_submissions.status) reflects the
    // new decision instead of staying stuck on the old one.
    const { error } = await supabase.from("audit_submissions").update({ status: "submitted" }).eq("id", submissionId);
    if (error) throw new Error(error.message);
  }

  await logActivity({
    actor,
    module: "audit_results",
    recordId: result.id,
    action: existing ? "update" : "create",
    previousValue: existing ?? null,
    newValue: result,
    teamLeaderId: submission.team_leader_id,
  });

  revalidatePath(`/audits/${submission.audit_cycle_id}`);
  revalidatePath(`/audits/${submission.audit_cycle_id}/submissions/${submissionId}`);
  return result;
}
