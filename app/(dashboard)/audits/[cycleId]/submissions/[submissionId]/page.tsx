import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  getModuleCompletionMap,
  getTeamDeadline,
  getMissingEngagementTypes,
  getGbWithoutPdpSlot,
  getModuleLastUpdated,
  getModuleMemberTimestamps,
  MEMBER_TIMESTAMP_MODULE_KEYS,
  type MemberTimestampModuleKey,
} from "@/lib/audit-completion";
import {
  AUDIT_MODULE_LABELS,
  exemptModuleKeysOf,
  requiredEngagementTypesFor,
  type AuditModuleKey,
} from "@/lib/audit-modules";
import { AUDIT_QUESTION_TYPE_LABELS } from "@/lib/validation/audit";
import { ReviewForm } from "./review-form";
import { FinalizeForm } from "./finalize-form";
import { ModulePreviewDialog } from "./module-preview-dialog";
import { ExtendCorrectionWindowDialog } from "./extend-correction-window-dialog";
import { AuditResources } from "../../audit-resources";
import { FileLink } from "@/components/shared/file-link";
import { getAuditFileUrl } from "@/lib/storage";
import { formatIST } from "@/lib/date";
import { BackLink } from "@/components/shared/back-link";
import type { Json, Tables } from "@/lib/types/database.types";

const SUBMISSION_STATUS_VARIANT: Record<string, "success" | "outline" | "warning" | "destructive"> = {
  not_submitted: "outline",
  submitted: "success",
  correction_required: "destructive",
  resubmitted: "warning",
};

export default async function AuditSubmissionReviewPage({
  params,
}: {
  params: Promise<{ cycleId: string; submissionId: string }>;
}) {
  const { cycleId, submissionId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const canReview =
    user.role === "administrator" ||
    user.role === "pm_manager" ||
    user.role === "vice_president" ||
    user.role === "lcp";
  if (!canReview) redirect(`/audits/${cycleId}`);

  const supabase = await createClient();
  const { data: submission } = await supabase
    .from("audit_submissions")
    .select(
      "*, team_leader:users!audit_submissions_team_leader_id_fkey(full_name, email), department:departments!audit_submissions_department_id_fkey(name), current_version:audit_submission_versions!fk_audit_submissions_current_version(answers, version_number, submitted_at)",
    )
    .eq("id", submissionId)
    .maybeSingle();

  if (!submission || submission.audit_cycle_id !== cycleId) notFound();

  const [
    { data: cycle },
    { data: requirements },
    { data: questions },
    { data: existingResult },
    { data: resources },
    { data: exemptions },
  ] = await Promise.all([
    supabase.from("audit_cycles").select("*").eq("id", cycleId).single(),
    supabase.from("audit_requirements").select("*").eq("audit_cycle_id", cycleId),
    supabase.from("audit_questions").select("*").eq("audit_cycle_id", cycleId).order("question_order"),
    supabase.from("audit_results").select("*").eq("audit_submission_id", submissionId).maybeSingle(),
    supabase.from("audit_cycle_resources").select("*").eq("audit_cycle_id", cycleId).order("created_at"),
    supabase
      .from("audit_exemptions")
      .select("*")
      .eq("audit_cycle_id", cycleId)
      .eq("team_leader_id", submission.team_leader_id),
  ]);

  if (!cycle) notFound();

  const exemptModuleKeys = exemptModuleKeysOf(exemptions ?? []);
  // Compulsory engagement types relaxed for this Team Leader one by one.
  const relaxedEngagementTypes = new Set(
    (exemptions ?? []).map((e) => e.engagement_type).filter((t): t is string => !!t),
  );
  const exemptQuestionIds = new Set(
    (exemptions ?? []).map((e) => e.question_id).filter((id): id is string => !!id),
  );

  const canFinalize =
    user.role === "administrator" ||
    user.role === "pm_manager" ||
    user.role === "vice_president" ||
    user.role === "lcp";
  const moduleKeys = (requirements ?? []).map((r) => r.module_key as AuditModuleKey);
  const memberTimestampKeys = moduleKeys.filter((k): k is MemberTimestampModuleKey =>
    (MEMBER_TIMESTAMP_MODULE_KEYS as readonly string[]).includes(k),
  );
  const requiredEngagementTypes =
    (requirements ?? []).find((r) => r.module_key === "engagement")?.required_engagement_types ?? [];
  const engagementTypesToLog = requiredEngagementTypesFor(requiredEngagementTypes, exemptions ?? []);
  const teamDeadline = await getTeamDeadline(supabase, cycle, submission.team_leader_id);
  const [completion, missingEngagementTypes, gbWithoutPdpSlot, lastUpdated, memberTimestampEntries] = await Promise.all([
    getModuleCompletionMap(
      supabase,
      moduleKeys,
      submission.team_leader_id,
      cycle.period,
      engagementTypesToLog,
      teamDeadline,
    ),
    getMissingEngagementTypes(
      supabase,
      submission.team_leader_id,
      cycle.period,
      engagementTypesToLog,
      teamDeadline,
    ),
    moduleKeys.includes("pdp_tribes")
      ? getGbWithoutPdpSlot(supabase, submission.team_leader_id)
      : Promise.resolve([] as string[]),
    getModuleLastUpdated(supabase, moduleKeys, submission.team_leader_id, cycle.period),
    Promise.all(
      memberTimestampKeys.map(
        async (key) =>
          [key, await getModuleMemberTimestamps(supabase, key, submission.team_leader_id, cycle.period)] as const,
      ),
    ),
  ]);
  const memberTimestampsByModule = new Map(memberTimestampEntries);
  const answers = (submission.current_version?.answers as Record<string, Json> | null) ?? {};
  const unansweredCount = (questions ?? []).filter((q) => {
    if (exemptQuestionIds.has(q.id)) return false;
    const a = answers[q.id];
    return a === undefined || a === null || a === "" || (Array.isArray(a) && a.length === 0);
  }).length;
  const instructionsByModule = new Map((requirements ?? []).map((r) => [r.module_key, r.instructions]));
  const questionsBySection = new Map<string, Tables<"audit_questions">[]>();
  for (const q of questions ?? []) {
    const key = q.section_title ?? "";
    questionsBySection.set(key, [...(questionsBySection.get(key) ?? []), q]);
  }

  function formatTimestamp(iso: string | null) {
    if (!iso) return "Never updated";
    return formatIST(iso);
  }

  return (
    <div className="space-y-6">
      <div>
        <BackLink href={`/audits/${cycleId}`} label={`Back to ${cycle.name}`} />
        <h1 className="text-2xl font-semibold tracking-tight">{submission.team_leader?.full_name}</h1>
        <p className="text-muted-foreground">
          {submission.department?.name} · {submission.team_leader?.email}
        </p>
        <Badge className="mt-2" variant={SUBMISSION_STATUS_VARIANT[submission.status] ?? "outline"}>
          {submission.status}
        </Badge>
      </div>

      <AuditResources cycleId={cycleId} resources={resources ?? []} canManage={false} />

      <Card>
        <CardHeader>
          <CardTitle>Checklist (at time of review)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {moduleKeys.map((key) => {
            const members = memberTimestampsByModule.get(key as MemberTimestampModuleKey);
            const exempt = exemptModuleKeys.has(key);
            return (
              <div key={key}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2">
                    <span className={exempt ? "text-muted-foreground" : completion[key] ? "text-success" : "text-destructive"}>
                      {exempt ? "–" : completion[key] ? "✓" : "✗"}
                    </span>
                    {AUDIT_MODULE_LABELS[key]}
                    {exempt && <Badge variant="secondary">Relaxed</Badge>}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground text-xs">{formatTimestamp(lastUpdated[key])}</span>
                    {!exempt && <ModulePreviewDialog cycleId={cycleId} submissionId={submissionId} moduleKey={key} />}
                  </div>
                </div>
                {instructionsByModule.get(key) && (
                  <p className="text-muted-foreground pl-6 text-xs">{instructionsByModule.get(key)}</p>
                )}
                {key === "pdp_tribes" && !exempt && gbWithoutPdpSlot.length > 0 && (
                  <p className="text-destructive pl-6 text-xs">
                    GB {gbWithoutPdpSlot.join(", ")} have not picked PDP Slot yet
                  </p>
                )}
                {key === "engagement" && requiredEngagementTypes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 pl-6">
                    <span className="text-muted-foreground text-xs">Compulsory engagements:</span>
                    {requiredEngagementTypes.map((t) => {
                      const missing = missingEngagementTypes.includes(t);
                      if (exempt || relaxedEngagementTypes.has(t)) {
                        return (
                          <Badge key={t} variant="secondary">
                            {exempt ? t : `${t} · Relaxed`}
                          </Badge>
                        );
                      }
                      return (
                        <Badge key={t} variant={missing ? "destructive" : "success"}>
                          {`${missing ? "✗" : "✓"} ${t}`}
                        </Badge>
                      );
                    })}
                  </div>
                )}
                {members && members.length > 0 && (
                  <div className="mt-1 mb-2 space-y-1 rounded-md border p-3">
                    <p className="text-muted-foreground text-xs font-medium">Per Junior Manager</p>
                    {members.map((m) => (
                      <div key={m.memberId} className="flex items-center justify-between gap-2 text-sm">
                        <span className="flex items-center gap-2">
                          <span className={m.updatedAt ? "text-success" : "text-destructive"}>
                            {m.updatedAt ? "✓" : "✗"}
                          </span>
                          {m.memberName}
                        </span>
                        <span className="text-muted-foreground text-xs">{formatTimestamp(m.updatedAt)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Answers{unansweredCount > 0 && ` — ${unansweredCount} unanswered`}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {!questions || questions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No custom questions for this cycle.</p>
          ) : (
            [...questionsBySection.entries()]
              .sort(([a], [b]) => (a === "" ? -1 : b === "" ? 1 : 0))
              .map(([sectionTitle, sectionQuestions]) => (
                <div key={sectionTitle || "__ungrouped"} className="space-y-3">
                  {sectionTitle && <h3 className="text-sm font-semibold">{sectionTitle}</h3>}
                  {sectionQuestions.map((q) => {
                    const a = answers[q.id];
                    const exempt = exemptQuestionIds.has(q.id);
                    const isUnanswered =
                      !exempt &&
                      (a === undefined || a === null || a === "" || (Array.isArray(a) && a.length === 0));
                    return (
                      <div key={q.id} className={`rounded-md border p-3 ${isUnanswered ? "border-destructive" : ""}`}>
                        <p className="flex items-center gap-2 text-sm font-medium">
                          {q.question_text}
                          {isUnanswered && <span className="text-destructive ml-2 text-xs">Unanswered</span>}
                          {exempt && <Badge variant="secondary">Relaxed</Badge>}
                        </p>
                        <p className="text-muted-foreground text-xs">{AUDIT_QUESTION_TYPE_LABELS[q.question_type]}</p>
                        {q.question_type === "file_upload" ? (
                          <div className="mt-1 flex flex-wrap gap-3">
                            {Array.isArray(a) && a.length > 0 ? (
                              (a as string[]).map((path, i) => (
                                <FileLink
                                  key={path}
                                  path={path}
                                  label={`File ${i + 1}`}
                                  resolveUrl={getAuditFileUrl}
                                />
                              ))
                            ) : (
                              <span className="text-sm">—</span>
                            )}
                          </div>
                        ) : (
                          <p className="mt-1 text-sm">
                            {Array.isArray(a) ? a.join(", ") : (a as string | undefined) || "—"}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Review</CardTitle>
          {existingResult?.initial_released_at && existingResult.correction_window_end && (
            <ExtendCorrectionWindowDialog
              resultId={existingResult.id}
              currentEnd={existingResult.correction_window_end}
            />
          )}
        </CardHeader>
        <CardContent className="space-y-2">
          {existingResult?.initial_released_at && existingResult.correction_window_start && (
            <p className="text-muted-foreground text-xs">
              Correction window: {formatIST(existingResult.correction_window_start)} –{" "}
              {formatIST(existingResult.correction_window_end)}
            </p>
          )}
          <ReviewForm submissionId={submission.id} existingResult={existingResult ?? null} />
        </CardContent>
      </Card>

      {canFinalize && existingResult && (
        <Card>
          <CardHeader>
            <CardTitle>Finalize & release</CardTitle>
          </CardHeader>
          <CardContent>
            <FinalizeForm submissionId={submission.id} result={existingResult} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
