"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { getModuleCompletionMap } from "@/lib/audit-completion";
import type { AuditModuleKey } from "@/lib/audit-modules";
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

  const now = Date.now();
  if (now < new Date(cycle.start_date).getTime()) throw new Error("This audit cycle hasn't opened yet.");
  if (now > new Date(cycle.submission_deadline).getTime()) throw new Error("The submission deadline has passed.");

  const [{ data: requirements }, { data: questions }, { data: exemptions }] = await Promise.all([
    supabase.from("audit_requirements").select("module_key").eq("audit_cycle_id", cycleId),
    supabase.from("audit_questions").select("*").eq("audit_cycle_id", cycleId),
    supabase
      .from("audit_exemptions")
      .select("module_key, question_id")
      .eq("audit_cycle_id", cycleId)
      .eq("team_leader_id", actor.id),
  ]);

  const exemptModuleKeys = new Set((exemptions ?? []).map((e) => e.module_key).filter((k): k is string => !!k));
  const exemptQuestionIds = new Set((exemptions ?? []).map((e) => e.question_id).filter((id): id is string => !!id));

  const moduleKeys = (requirements ?? []).map((r) => r.module_key as AuditModuleKey);
  const completion = await getModuleCompletionMap(supabase, moduleKeys, actor.id, cycle.period);
  const incompleteModules = moduleKeys.filter((key) => !completion[key] && !exemptModuleKeys.has(key));
  if (incompleteModules.length > 0) {
    throw new Error(`Complete these modules before submitting: ${incompleteModules.join(", ")}`);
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

  const { data: existing } = await supabase
    .from("audit_submissions")
    .select("*")
    .eq("audit_cycle_id", cycleId)
    .eq("team_leader_id", actor.id)
    .maybeSingle();

  let submissionId: string;
  if (existing) {
    submissionId = existing.id;
    const nextStatus = existing.status === "correction_required" ? "resubmitted" : "submitted";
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
