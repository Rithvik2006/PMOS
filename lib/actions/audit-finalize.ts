"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { createNotification } from "@/lib/notifications";
import { auditReviewFormSchema, correctionWindowFormSchema } from "@/lib/validation/audit-review";

const FINALIZE_ROLES = ["administrator", "pm_manager", "vice_president", "lcp"] as const;

// Finalizes the audit result for one submission. Available once the initial
// result has been released (the correction window has been defined) — can
// be used any time during or after that window.
export async function finalizeAuditResult(submissionId: string, values: unknown) {
  const actor = await requireRole(...FINALIZE_ROLES);
  const parsed = auditReviewFormSchema.parse(values);

  const supabase = await createClient();
  const { data: existing, error: existingError } = await supabase
    .from("audit_results")
    .select("*")
    .eq("audit_submission_id", submissionId)
    .single();
  if (existingError) throw new Error("Run the initial review before finalizing.");
  if (!existing.initial_released_at) {
    throw new Error("Release the initial result to the Team Leader (with a correction window) before finalizing.");
  }

  const { data: result, error } = await supabase
    .from("audit_results")
    .update({
      final_result: parsed.result,
      final_remarks: parsed.remarks,
      finalized_by: actor.id,
      finalized_at: new Date().toISOString(),
    })
    .eq("id", existing.id)
    .select()
    .single();
  if (error) throw new Error(error.message);

  const { data: submission } = await supabase
    .from("audit_submissions")
    .select("audit_cycle_id, team_leader_id")
    .eq("id", submissionId)
    .single();

  await logActivity({
    actor,
    module: "audit_results",
    recordId: result.id,
    action: "update",
    previousValue: existing,
    newValue: result,
    teamLeaderId: submission?.team_leader_id,
  });

  if (submission) {
    revalidatePath(`/audits/${submission.audit_cycle_id}`);
    revalidatePath(`/audits/${submission.audit_cycle_id}/submissions/${submissionId}`);
  }
  return result;
}

// Releases every reviewed-but-not-yet-released initial result in a cycle to
// their Team Leaders at once, opening the same correction window for all of
// them — the Team Leader can't see their initial result until this fires.
export async function bulkReleaseInitialResults(cycleId: string, values: unknown) {
  const actor = await requireRole(...FINALIZE_ROLES);
  const parsed = correctionWindowFormSchema.parse(values);

  const supabase = await createClient();
  const { data: submissions } = await supabase
    .from("audit_submissions")
    .select("id, team_leader_id")
    .eq("audit_cycle_id", cycleId);
  const submissionIds = (submissions ?? []).map((s) => s.id);
  if (submissionIds.length === 0) return { released: 0 };

  const { data: eligible } = await supabase
    .from("audit_results")
    .select("*")
    .in("audit_submission_id", submissionIds)
    .not("initial_result", "is", null)
    .is("initial_released_at", null);

  if (!eligible || eligible.length === 0) return { released: 0 };

  const releasedAt = new Date().toISOString();
  const windowStart = new Date(parsed.correction_window_start).toISOString();
  const windowEnd = new Date(parsed.correction_window_end).toISOString();

  const { data: updated, error } = await supabase
    .from("audit_results")
    .update({
      initial_released_at: releasedAt,
      initial_released_by: actor.id,
      correction_window_start: windowStart,
      correction_window_end: windowEnd,
    })
    .in(
      "id",
      eligible.map((r) => r.id),
    )
    .select();
  if (error) throw new Error(error.message);

  const teamLeaderBySubmission = new Map((submissions ?? []).map((s) => [s.id, s.team_leader_id]));

  await Promise.all(
    (updated ?? []).map(async (result) => {
      const teamLeaderId = teamLeaderBySubmission.get(result.audit_submission_id);
      await logActivity({
        actor,
        module: "audit_results",
        recordId: result.id,
        action: "update",
        teamLeaderId,
      });
      if (teamLeaderId) {
        await createNotification({
          recipientUserId: teamLeaderId,
          title: "Audit result available",
          body: `Your initial audit result is in. You can make corrections until ${new Date(windowEnd).toLocaleString()}.`,
          linkUrl: `/audits/${cycleId}`,
        });
      }
    }),
  );

  revalidatePath(`/audits/${cycleId}`);
  return { released: updated?.length ?? 0 };
}

// Releases every finalized-but-not-yet-released final status in a cycle to
// their Team Leaders at once. Can be used any time during or after the
// correction window (there is no lower bound — finalizing itself already
// requires the initial result to have been released).
export async function bulkReleaseFinalResults(cycleId: string) {
  const actor = await requireRole(...FINALIZE_ROLES);

  const supabase = await createClient();
  const { data: submissions } = await supabase
    .from("audit_submissions")
    .select("id, team_leader_id")
    .eq("audit_cycle_id", cycleId);
  const submissionIds = (submissions ?? []).map((s) => s.id);
  if (submissionIds.length === 0) return { released: 0 };

  const { data: eligible } = await supabase
    .from("audit_results")
    .select("*")
    .in("audit_submission_id", submissionIds)
    .not("final_result", "is", null)
    .eq("is_released", false);

  if (!eligible || eligible.length === 0) return { released: 0 };

  const releasedAt = new Date().toISOString();

  const { data: updated, error } = await supabase
    .from("audit_results")
    .update({
      is_released: true,
      released_by: actor.id,
      released_at: releasedAt,
    })
    .in(
      "id",
      eligible.map((r) => r.id),
    )
    .select();
  if (error) throw new Error(error.message);

  const teamLeaderBySubmission = new Map((submissions ?? []).map((s) => [s.id, s.team_leader_id]));

  await Promise.all(
    (updated ?? []).map(async (result) => {
      const teamLeaderId = teamLeaderBySubmission.get(result.audit_submission_id);
      await logActivity({
        actor,
        module: "audit_results",
        recordId: result.id,
        action: "update",
        teamLeaderId,
      });
      if (teamLeaderId) {
        await createNotification({
          recipientUserId: teamLeaderId,
          title: "Audit result released",
          body:
            result.final_result === "pass"
              ? "Your final audit result is in: you passed."
              : "Your final audit result is in.",
          linkUrl: `/audits/${cycleId}`,
        });
      }
    }),
  );

  revalidatePath(`/audits/${cycleId}`);
  return { released: updated?.length ?? 0 };
}
