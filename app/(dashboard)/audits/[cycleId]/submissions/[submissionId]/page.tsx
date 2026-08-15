import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  getModuleCompletionMap,
  getModuleLastUpdated,
  getModuleMemberTimestamps,
  MEMBER_TIMESTAMP_MODULE_KEYS,
  type MemberTimestampModuleKey,
} from "@/lib/audit-completion";
import { AUDIT_MODULE_LABELS, type AuditModuleKey } from "@/lib/audit-modules";
import { AUDIT_QUESTION_TYPE_LABELS } from "@/lib/validation/audit";
import { ReviewForm } from "./review-form";
import { FinalizeForm } from "./finalize-form";
import type { Json } from "@/lib/types/database.types";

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

  const [{ data: cycle }, { data: requirements }, { data: questions }, { data: existingResult }] =
    await Promise.all([
      supabase.from("audit_cycles").select("*").eq("id", cycleId).single(),
      supabase.from("audit_requirements").select("module_key").eq("audit_cycle_id", cycleId),
      supabase.from("audit_questions").select("*").eq("audit_cycle_id", cycleId).order("question_order"),
      supabase.from("audit_results").select("*").eq("audit_submission_id", submissionId).maybeSingle(),
    ]);

  if (!cycle) notFound();

  const canFinalize =
    user.role === "administrator" ||
    user.role === "pm_manager" ||
    user.role === "vice_president" ||
    user.role === "lcp";
  const moduleKeys = (requirements ?? []).map((r) => r.module_key as AuditModuleKey);
  const memberTimestampKeys = moduleKeys.filter((k): k is MemberTimestampModuleKey =>
    (MEMBER_TIMESTAMP_MODULE_KEYS as readonly string[]).includes(k),
  );
  const [completion, lastUpdated, memberTimestampEntries] = await Promise.all([
    getModuleCompletionMap(supabase, moduleKeys, submission.team_leader_id, cycle.period),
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
    const a = answers[q.id];
    return a === undefined || a === null || a === "" || (Array.isArray(a) && a.length === 0);
  }).length;

  function formatTimestamp(iso: string | null) {
    if (!iso) return "Never updated";
    return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{submission.team_leader?.full_name}</h1>
        <p className="text-muted-foreground">
          {submission.department?.name} · {submission.team_leader?.email}
        </p>
        <Badge className="mt-2" variant={SUBMISSION_STATUS_VARIANT[submission.status] ?? "outline"}>
          {submission.status}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Checklist (at time of review)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {moduleKeys.map((key) => {
            const members = memberTimestampsByModule.get(key as MemberTimestampModuleKey);
            return (
              <div key={key}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2">
                    <span className={completion[key] ? "text-success" : "text-destructive"}>
                      {completion[key] ? "✓" : "✗"}
                    </span>
                    {AUDIT_MODULE_LABELS[key]}
                  </span>
                  <span className="text-muted-foreground text-xs">{formatTimestamp(lastUpdated[key])}</span>
                </div>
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
        <CardContent className="space-y-3">
          {!questions || questions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No custom questions for this cycle.</p>
          ) : (
            questions.map((q) => {
              const a = answers[q.id];
              const isUnanswered = a === undefined || a === null || a === "" || (Array.isArray(a) && a.length === 0);
              return (
                <div key={q.id} className={`rounded-md border p-3 ${isUnanswered ? "border-destructive" : ""}`}>
                  <p className="text-sm font-medium">
                    {q.question_text}
                    {isUnanswered && <span className="text-destructive ml-2 text-xs">Unanswered</span>}
                  </p>
                  <p className="text-muted-foreground text-xs">{AUDIT_QUESTION_TYPE_LABELS[q.question_type]}</p>
                  <p className="mt-1 text-sm">{Array.isArray(a) ? a.join(", ") : (a as string | undefined) || "—"}</p>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Review</CardTitle>
        </CardHeader>
        <CardContent>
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
