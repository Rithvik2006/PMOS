"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { createNotification } from "@/lib/notifications";
import { formatIST } from "@/lib/date";
import { hasCycleExemption } from "@/lib/audit-modules";
import {
  auditReviewFormSchema,
  correctionWindowFormSchema,
  failNoSubmissionFormSchema,
} from "@/lib/validation/audit-review";
import { parseOrThrow } from "@/lib/validation/parse";

const FINALIZE_ROLES = ["administrator", "pm_manager", "vice_president", "lcp"] as const;

// Finalizes the audit result for one submission. Available once the initial
// result has been released (the correction window has been defined) — can
// be used any time during or after that window. Re-finalizing after the
// final result has already been released to the Team Leader is allowed too
// (e.g. correcting a fail to a pass) — since `is_released` is left as-is,
// the correction is visible to them immediately, no separate re-release step.
export async function finalizeAuditResult(submissionId: string, values: unknown) {
  const actor = await requireRole(...FINALIZE_ROLES);
  const parsed = parseOrThrow(auditReviewFormSchema, values);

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

  // Already released before this call, and the result actually changed —
  // this is a correction to something the Team Leader already saw, not the
  // first release (bulkReleaseFinalResults already notifies for that case).
  if (submission && existing.is_released && existing.final_result !== result.final_result) {
    await createNotification({
      recipientUserId: submission.team_leader_id,
      title: "Audit result corrected",
      body:
        result.final_result === "pass"
          ? "Your final audit result was corrected: you passed."
          : "Your final audit result was corrected.",
      linkUrl: `/audits/${submission.audit_cycle_id}`,
    });
  }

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
  const parsed = parseOrThrow(correctionWindowFormSchema, values);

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
          body: `Your initial audit result is in. You can make corrections until ${formatIST(windowEnd)}.`,
          linkUrl: `/audits/${cycleId}`,
        });
      }
    }),
  );

  revalidatePath(`/audits/${cycleId}`);
  return { released: updated?.length ?? 0 };
}

// Changes the correction window (both start and end, not just a later end
// like extendCorrectionWindow) for every Team Leader in a cycle who's
// currently in the correction phase — initial result released, final not
// yet released. For fixing a mistake in the window set by
// bulkReleaseInitialResults, not just extending it.
export async function bulkUpdateCorrectionWindow(cycleId: string, values: unknown) {
  const actor = await requireRole(...FINALIZE_ROLES);
  const parsed = parseOrThrow(correctionWindowFormSchema, values);

  const supabase = await createClient();
  const { data: submissions } = await supabase
    .from("audit_submissions")
    .select("id, team_leader_id")
    .eq("audit_cycle_id", cycleId);
  const submissionIds = (submissions ?? []).map((s) => s.id);
  if (submissionIds.length === 0) return { updated: 0 };

  const { data: eligible } = await supabase
    .from("audit_results")
    .select("*")
    .in("audit_submission_id", submissionIds)
    .not("initial_released_at", "is", null)
    .eq("is_released", false);

  if (!eligible || eligible.length === 0) return { updated: 0 };

  const windowStart = new Date(parsed.correction_window_start).toISOString();
  const windowEnd = new Date(parsed.correction_window_end).toISOString();

  const { data: updated, error } = await supabase
    .from("audit_results")
    .update({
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
          title: "Correction window updated",
          body: `Your correction window is now ${formatIST(windowStart)} – ${formatIST(windowEnd)}.`,
          linkUrl: `/audits/${cycleId}`,
        });
      }
    }),
  );

  revalidatePath(`/audits/${cycleId}`);
  return { updated: updated?.length ?? 0 };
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

// Manually fails a Senior Manager who never submitted by the deadline —
// only usable once the deadline has passed, and only when no submission
// exists yet (if they did submit, use the normal review flow instead).
// The caller picks per situation: `immediate` skips straight to a released
// final fail (nothing was submitted, so there's nothing to correct);
// non-immediate leaves it as a normal initial fail that flows through the
// existing bulkReleaseInitialResults -> correction window -> finalize ->
// bulkReleaseFinalResults pipeline like any other reviewed submission.
export async function failNoSubmission(cycleId: string, teamLeaderId: string, values: unknown) {
  const actor = await requireRole(...FINALIZE_ROLES);
  const parsed = parseOrThrow(failNoSubmissionFormSchema, values);

  const supabase = await createClient();
  const [{ data: cycle, error: cycleError }, { data: extension }] = await Promise.all([
    supabase.from("audit_cycles").select("submission_deadline").eq("id", cycleId).single(),
    supabase
      .from("audit_deadline_extensions")
      .select("extended_deadline")
      .eq("audit_cycle_id", cycleId)
      .eq("team_leader_id", teamLeaderId)
      .maybeSingle(),
  ]);
  if (cycleError) throw new Error(cycleError.message);
  const effectiveDeadline = extension?.extended_deadline
    ? new Date(extension.extended_deadline).getTime()
    : new Date(cycle.submission_deadline).getTime();
  if (Date.now() <= effectiveDeadline) {
    throw new Error("Can't fail before the submission deadline passes.");
  }

  const { data: existingSubmission } = await supabase
    .from("audit_submissions")
    .select("id")
    .eq("audit_cycle_id", cycleId)
    .eq("team_leader_id", teamLeaderId)
    .maybeSingle();
  if (existingSubmission) {
    throw new Error("This Team Leader already has a submission — use the normal review flow instead.");
  }

  const { data: cycleExemptions } = await supabase
    .from("audit_exemptions")
    .select("module_key, question_id")
    .eq("audit_cycle_id", cycleId)
    .eq("team_leader_id", teamLeaderId)
    .is("module_key", null)
    .is("question_id", null);
  if (hasCycleExemption(cycleExemptions ?? [])) {
    throw new Error("This Team Leader is relaxed from this entire audit cycle — can't fail them.");
  }

  const { data: teamLeader, error: teamLeaderError } = await supabase
    .from("users")
    .select("department_id")
    .eq("id", teamLeaderId)
    .single();
  if (teamLeaderError) throw new Error(teamLeaderError.message);
  if (!teamLeader.department_id) throw new Error("This Team Leader has no department assigned");

  const { data: submission, error: submissionError } = await supabase
    .from("audit_submissions")
    .insert({
      audit_cycle_id: cycleId,
      team_leader_id: teamLeaderId,
      department_id: teamLeader.department_id,
      status: "not_submitted",
    })
    .select()
    .single();
  if (submissionError) throw new Error(submissionError.message);

  const remarks = parsed.remarks ?? "No submission received by the deadline";
  const now = new Date().toISOString();

  const patch = {
    audit_submission_id: submission.id,
    initial_result: "fail" as const,
    initial_remarks: remarks,
    initial_reviewed_by: actor.id,
    initial_reviewed_at: now,
    ...(parsed.immediate && {
      initial_released_at: now,
      initial_released_by: actor.id,
      final_result: "fail" as const,
      final_remarks: remarks,
      finalized_by: actor.id,
      finalized_at: now,
      is_released: true,
      released_by: actor.id,
      released_at: now,
    }),
  };

  const { data: result, error: resultError } = await supabase
    .from("audit_results")
    .insert(patch)
    .select()
    .single();
  if (resultError) throw new Error(resultError.message);

  await logActivity({
    actor,
    module: "audit_results",
    recordId: result.id,
    action: "create",
    newValue: result,
    teamLeaderId,
  });

  // Only notify when the result is actually released to them (the immediate
  // case). Otherwise it's just marked — they hear about it when the initial
  // results are released (bulkReleaseInitialResults).
  if (parsed.immediate) {
    await createNotification({
      recipientUserId: teamLeaderId,
      title: "Audit result released",
      body: "Your final audit result is in: you did not submit and were marked failed.",
      linkUrl: `/audits/${cycleId}`,
    });
  }

  revalidatePath(`/audits/${cycleId}`);
  revalidatePath(`/audits/${cycleId}/submissions/${submission.id}`);
  return result;
}

// Gives one person's correction window a later end time than everyone
// else's — the window otherwise comes from a single bulk release
// (bulkReleaseInitialResults) applied identically to every submission.
// Only usable once that release has happened (a window has to exist
// before it can be extended).
export async function extendCorrectionWindow(resultId: string, newEnd: string, reason?: string) {
  const actor = await requireRole(...FINALIZE_ROLES);

  const supabase = await createClient();
  const { data: existing, error: existingError } = await supabase
    .from("audit_results")
    .select("*")
    .eq("id", resultId)
    .single();
  if (existingError) throw new Error(existingError.message);
  if (!existing.initial_released_at) {
    throw new Error("Release the initial result before extending its correction window.");
  }

  const { data: result, error } = await supabase
    .from("audit_results")
    .update({ correction_window_end: new Date(newEnd).toISOString() })
    .eq("id", resultId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  const { data: submission } = await supabase
    .from("audit_submissions")
    .select("audit_cycle_id, team_leader_id")
    .eq("id", existing.audit_submission_id)
    .single();

  await logActivity({
    actor,
    module: "audit_results",
    recordId: resultId,
    action: "update",
    previousValue: existing,
    newValue: result,
    teamLeaderId: submission?.team_leader_id,
    reason: reason ?? null,
  });

  if (submission?.team_leader_id) {
    await createNotification({
      recipientUserId: submission.team_leader_id,
      title: "Correction window extended",
      body: `You now have until ${formatIST(result.correction_window_end)} to make corrections.`,
      linkUrl: `/audits/${submission.audit_cycle_id}`,
    });
  }

  if (submission) {
    revalidatePath(`/audits/${submission.audit_cycle_id}`);
    revalidatePath(`/audits/${submission.audit_cycle_id}/submissions/${existing.audit_submission_id}`);
  }
  return result;
}
