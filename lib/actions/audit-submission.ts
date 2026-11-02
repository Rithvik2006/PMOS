"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import {
  getModuleCompletionMap,
  getMissingEngagementTypes,
  getGbWithoutPdpSlot,
  getTeamDeadline,
} from "@/lib/audit-completion";
import {
  exemptModuleKeysOf,
  hasCycleExemption,
  requiredEngagementTypesFor,
  type AuditModuleKey,
} from "@/lib/audit-modules";
import type { Json } from "@/lib/types/database.types";

// Senior Manager submits (or resubmits) their audit checklist + custom
// question answers for an active cycle. Re-validates required modules and
// required questions server-side — the client checklist is a convenience,
// not the source of truth.
export async function submitAuditSubmission(cycleId: string, answers: Record<string, unknown>) {
  const actor = await requireRole("senior_manager");
  if (!actor.department_id) throw new Error("Your account has no department assigned");

  const supabase = await createClient();

  const { data: cycle, error: cycleError } = await supabase
    .from("audit_cycles")
    .select("*")
    .eq("id", cycleId)
    .single();
  if (cycleError) throw new Error(cycleError.message);
  if (cycle.status !== "active") throw new Error("This audit cycle is not open for submissions");

  const { data: cycleExemptions } = await supabase
    .from("audit_exemptions")
    .select("module_key, question_id")
    .eq("audit_cycle_id", cycleId)
    .eq("team_leader_id", actor.id)
    .is("module_key", null)
    .is("question_id", null);
  if (hasCycleExemption(cycleExemptions ?? [])) {
    throw new Error("You've been relaxed from this audit cycle — no submission is needed.");
  }

  const { data: existing } = await supabase
    .from("audit_submissions")
    .select("*")
    .eq("audit_cycle_id", cycleId)
    .eq("team_leader_id", actor.id)
    .maybeSingle();

  const now = Date.now();

  const { data: existingResult } = existing
    ? await supabase
        .from("audit_results")
        .select("initial_result, initial_released_at, correction_window_start, correction_window_end")
        .eq("audit_submission_id", existing.id)
        .maybeSingle()
    : { data: null };

  // A correction resubmission is governed by the correction window (opened
  // per-submission by releasing the initial result), not the cycle's
  // regular start/deadline window — those two windows are independent.
  // "resubmitted" still counts: the SM already resubmitted once but hasn't
  // been re-reviewed yet, so further resubmissions before the reviewer acts
  // again should still be governed by the same correction window, not the
  // (by then likely already past) normal deadline. failNoSubmission's
  // non-immediate path leaves status as "not_submitted" forever (it never
  // sets "correction_required") — once that initial fail is released, it's
  // still correction mode even though the status enum never reflects it.
  const isCorrection =
    existing?.status === "correction_required" ||
    existing?.status === "resubmitted" ||
    (existing?.status === "not_submitted" && existingResult?.initial_result === "fail");

  if (existing && isCorrection) {
    if (!existingResult?.initial_released_at) {
      throw new Error("The initial result hasn't been released yet — corrections aren't open.");
    }
    const windowStart = existingResult.correction_window_start
      ? new Date(existingResult.correction_window_start).getTime()
      : null;
    const windowEnd = existingResult.correction_window_end
      ? new Date(existingResult.correction_window_end).getTime()
      : null;
    if (windowStart !== null && now < windowStart) {
      throw new Error("The correction window hasn't opened yet.");
    }
    if (windowEnd !== null && now > windowEnd) {
      throw new Error("The correction window has closed.");
    }
  } else {
    if (now < new Date(cycle.start_date).getTime()) throw new Error("This audit cycle hasn't opened yet.");

    const { data: extension } = await supabase
      .from("audit_deadline_extensions")
      .select("extended_deadline")
      .eq("audit_cycle_id", cycleId)
      .eq("team_leader_id", actor.id)
      .maybeSingle();
    const effectiveDeadline = extension?.extended_deadline
      ? new Date(extension.extended_deadline).getTime()
      : new Date(cycle.submission_deadline).getTime();
    if (now > effectiveDeadline) throw new Error("The submission deadline has passed.");
  }

  const [{ data: requirements }, { data: questions }, { data: exemptions }] = await Promise.all([
    supabase.from("audit_requirements").select("module_key, required_engagement_types").eq("audit_cycle_id", cycleId),
    supabase.from("audit_questions").select("*").eq("audit_cycle_id", cycleId),
    supabase
      .from("audit_exemptions")
      .select("module_key, question_id, engagement_type")
      .eq("audit_cycle_id", cycleId)
      .eq("team_leader_id", actor.id),
  ]);

  const exemptModuleKeys = exemptModuleKeysOf(exemptions ?? []);
  const exemptQuestionIds = new Set((exemptions ?? []).map((e) => e.question_id).filter((id): id is string => !!id));

  const moduleKeys = (requirements ?? []).map((r) => r.module_key as AuditModuleKey);
  // Types relaxed for this Senior Manager don't have to be logged.
  const requiredEngagementTypes = requiredEngagementTypesFor(
    (requirements ?? []).find((r) => r.module_key === "engagement")?.required_engagement_types ?? [],
    exemptions ?? [],
  );
  const teamDeadline = await getTeamDeadline(supabase, cycle, actor.id);
  const completion = await getModuleCompletionMap(
    supabase,
    moduleKeys,
    actor.id,
    cycle.period,
    requiredEngagementTypes,
    teamDeadline,
  );
  const incompleteModules = moduleKeys.filter((key) => !completion[key] && !exemptModuleKeys.has(key));
  if (incompleteModules.length > 0) {
    const missingTypes = incompleteModules.includes("engagement")
      ? await getMissingEngagementTypes(supabase, actor.id, cycle.period, requiredEngagementTypes, teamDeadline)
      : [];
    const gbWithoutSlot = incompleteModules.includes("pdp_tribes")
      ? await getGbWithoutPdpSlot(supabase, actor.id)
      : [];
    throw new Error(
      `Complete these modules before submitting: ${incompleteModules.join(", ")}` +
        (missingTypes.length > 0 ? `. Engagements still to log: ${missingTypes.join(", ")}` : "") +
        (gbWithoutSlot.length > 0 ? `. Your GB ${gbWithoutSlot.join(", ")} have not picked PDP Slot yet` : ""),
    );
  }

  const missingAnswers = (questions ?? []).filter((q) => {
    if (!q.is_required || exemptQuestionIds.has(q.id)) return false;
    const value = answers[q.id];
    if (Array.isArray(value)) return value.length === 0;
    return value === undefined || value === null || value === "";
  });
  if (missingAnswers.length > 0) {
    throw new Error(`Answer all required questions before submitting.`);
  }

  let submissionId: string;
  if (existing) {
    submissionId = existing.id;
    // Move into (or stay in) "resubmitted" for any correction-mode
    // submission — including the failNoSubmission case, whose status was
    // "not_submitted" going in — so a second resubmission within the same
    // still-open correction window is still recognized as correction mode
    // instead of reverting to "submitted" and losing that state.
    const nextStatus = isCorrection ? "resubmitted" : "submitted";
    const { error } = await supabase
      .from("audit_submissions")
      .update({ status: nextStatus })
      .eq("id", submissionId);
    if (error) throw new Error(error.message);
  } else {
    const { data: created, error } = await supabase
      .from("audit_submissions")
      .insert({
        audit_cycle_id: cycleId,
        team_leader_id: actor.id,
        department_id: actor.department_id,
        status: "submitted",
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    submissionId = created.id;
  }

  const { data: lastVersion } = await supabase
    .from("audit_submission_versions")
    .select("version_number")
    .eq("audit_submission_id", submissionId)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextVersionNumber = (lastVersion?.version_number ?? 0) + 1;

  const { data: version, error: versionError } = await supabase
    .from("audit_submission_versions")
    .insert({
      audit_submission_id: submissionId,
      version_number: nextVersionNumber,
      answers: answers as Json,
      submitted_by: actor.id,
    })
    .select()
    .single();
  if (versionError) throw new Error(versionError.message);

  const { error: linkError } = await supabase
    .from("audit_submissions")
    .update({ current_version_id: version.id })
    .eq("id", submissionId);
  if (linkError) throw new Error(linkError.message);

  await logActivity({
    actor,
    module: "audit_submissions",
    recordId: submissionId,
    action: nextVersionNumber === 1 ? "create" : "update",
    newValue: { version_number: nextVersionNumber, answers } as Json,
  });

  revalidatePath(`/audits/${cycleId}`);
  return { submissionId, versionNumber: nextVersionNumber };
}
