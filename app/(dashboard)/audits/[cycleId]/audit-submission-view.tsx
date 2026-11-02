"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { submitAuditSubmission } from "@/lib/actions/audit-submission";
import {
  AUDIT_MODULE_LABELS,
  AUDIT_MODULE_LINKS,
  AUDIT_MODULES_WITHOUT_FILL_IN_LINK,
  exemptModuleKeysOf,
  type AuditModuleKey,
} from "@/lib/audit-modules";
import { AuditResources } from "./audit-resources";
import { FileLink } from "@/components/shared/file-link";
import { uploadAuditFile, getAuditFileUrl } from "@/lib/storage";
import { formatIST } from "@/lib/date";
import type { Tables } from "@/lib/types/database.types";

const STATUS_LABEL: Record<string, string> = {
  not_submitted: "Not submitted",
  submitted: "Submitted",
  correction_required: "Correction required",
  resubmitted: "Resubmitted",
};

const STATUS_VARIANT: Record<string, "success" | "outline" | "warning" | "destructive"> = {
  not_submitted: "outline",
  submitted: "success",
  correction_required: "destructive",
  resubmitted: "warning",
};

export function AuditSubmissionView({
  cycleId,
  userId,
  cycleActive,
  cycleStartDate,
  submissionDeadline,
  moduleKeys,
  requirements,
  completion,
  missingEngagementTypes,
  gbWithoutPdpSlot,
  questions,
  resources,
  exemptions,
  isCycleRelaxed,
  relaxedReason,
  submissionStatus,
  initialAnswers,
  releasedResult,
  initialReleasedResult,
}: {
  cycleId: string;
  userId: string;
  cycleActive: boolean;
  cycleStartDate: string;
  // The effective deadline for this specific person — already resolved
  // server-side against any personal extension (lib/actions/audit-
  // deadline-extensions.ts), not necessarily the cycle's raw default.
  submissionDeadline: string;
  moduleKeys: AuditModuleKey[];
  requirements: Tables<"audit_requirements">[];
  completion: Record<string, boolean>;
  // Compulsory engagement types (set on the Engagement requirement) this
  // Team Leader hasn't logged a meeting of yet this cycle.
  missingEngagementTypes: string[];
  // Junior Managers (GB) under this Team Leader with no PDP Tribe slot yet.
  gbWithoutPdpSlot: string[];
  questions: Tables<"audit_questions">[];
  resources: Tables<"audit_cycle_resources">[];
  exemptions: Tables<"audit_exemptions">[];
  // Relaxed from the entire cycle (see isCycleExemption) — the checklist,
  // resources and questions still show for reference, but no submission is
  // required or possible and there's never a pass/fail.
  isCycleRelaxed: boolean;
  // Reason given for the whole-cycle exemption — shown to the person
  // instead of a pass/fail once they know they've been relaxed.
  relaxedReason: string;
  submissionStatus: string;
  initialAnswers: Record<string, unknown>;
  releasedResult: { final_result: string | null; final_remarks: string | null } | null;
  initialReleasedResult: {
    initial_result: string | null;
    initial_remarks: string | null;
    correction_window_start: string | null;
    correction_window_end: string | null;
  } | null;
}) {
  const instructionsByModule = new Map(requirements.map((r) => [r.module_key, r.instructions]));
  const requiredEngagementTypes = requirements.find((r) => r.module_key === "engagement")?.required_engagement_types ?? [];
  const exemptModuleKeys = exemptModuleKeysOf(exemptions);
  // Compulsory engagement types relaxed for this person one by one.
  const relaxedEngagementTypes = new Set(exemptions.map((e) => e.engagement_type).filter((t): t is string => !!t));
  const exemptQuestionIds = new Set(
    exemptions.map((e) => e.question_id).filter((id): id is string => !!id),
  );

  const questionsBySection = new Map<string, Tables<"audit_questions">[]>();
  for (const q of questions) {
    const key = q.section_title ?? "";
    questionsBySection.set(key, [...(questionsBySection.get(key) ?? []), q]);
  }
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, unknown>>(initialAnswers);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const now = Date.now();
  // "resubmitted" is still mid-correction — the SM resubmitted once but the
  // reviewer hasn't re-reviewed it yet, so the correction window (not the
  // long-past normal deadline) should keep governing further resubmissions
  // until it closes or the reviewer acts again (which flips this back to
  // "correction_required" on a second fail, or clears it on a pass).
  // A manager who used "Fail (no submission)" (non-immediate) leaves the
  // submission's status as "not_submitted" forever — that action never sets
  // "correction_required" — so once that initial fail is released (opening
  // a correction window), a submission is still in correction mode without
  // the status enum ever reflecting it. Detect that from the result itself.
  const isCorrection =
    submissionStatus === "correction_required" ||
    submissionStatus === "resubmitted" ||
    (submissionStatus === "not_submitted" && initialReleasedResult?.initial_result === "fail");

  // A correction resubmission is governed by the correction window (once
  // the initial result is released), not the cycle's regular start/
  // deadline window — mirrors the server-side check in submitAuditSubmission.
  const correctionNotReleased = isCorrection && !initialReleasedResult?.correction_window_end;
  const correctionWindowNotOpenYet =
    isCorrection && !!initialReleasedResult?.correction_window_start
      ? now < new Date(initialReleasedResult.correction_window_start).getTime()
      : false;
  const correctionWindowClosed =
    isCorrection && !!initialReleasedResult?.correction_window_end
      ? now > new Date(initialReleasedResult.correction_window_end).getTime()
      : false;

  const windowNotOpenYet = !isCorrection && now < new Date(cycleStartDate).getTime();
  const windowClosed = !isCorrection && now > new Date(submissionDeadline).getTime();

  const incompleteCount = moduleKeys.filter((key) => !completion[key] && !exemptModuleKeys.has(key)).length;
  const missingRequired = questions.filter((q) => {
    if (!q.is_required || exemptQuestionIds.has(q.id)) return false;
    const value = answers[q.id];
    if (Array.isArray(value)) return value.length === 0;
    return value === undefined || value === null || value === "";
  });
  const canSubmit =
    !isCycleRelaxed &&
    cycleActive &&
    !windowNotOpenYet &&
    !windowClosed &&
    !correctionNotReleased &&
    !correctionWindowNotOpenYet &&
    !correctionWindowClosed &&
    incompleteCount === 0 &&
    missingRequired.length === 0;

  function setAnswer(questionId: string, value: unknown) {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  }

  async function handleSubmit() {
    setIsSubmitting(true);
    try {
      await submitAuditSubmission(cycleId, answers);
      toast.success("Audit submitted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to submit");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {isCycleRelaxed && (
        <Card className="border-secondary-foreground/20 bg-secondary/50">
          <CardContent className="p-4 text-sm">
            <span className="font-medium">You&apos;ve been relaxed for this entire audit cycle</span> — {relaxedReason}.
            No submission is needed and you won&apos;t receive a pass/fail for it — everything below is shown for
            your reference only.
          </CardContent>
        </Card>
      )}

      <AuditResources cycleId={cycleId} resources={resources} canManage={false} />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Your submission</CardTitle>
          {isCycleRelaxed ? (
            <Badge variant="secondary">Relaxed</Badge>
          ) : (
            <Badge variant={STATUS_VARIANT[submissionStatus]}>{STATUS_LABEL[submissionStatus]}</Badge>
          )}
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm text-muted-foreground">
            {isCycleRelaxed
              ? `You've been relaxed for this cycle — ${relaxedReason}.`
              : "Complete every required module below and answer the questions, then submit."}
          </p>
          {releasedResult && (
            <div className="rounded-md border p-3 text-sm">
              <p>
                Final result:{" "}
                <Badge variant={releasedResult.final_result === "pass" ? "success" : "destructive"}>
                  {releasedResult.final_result}
                </Badge>
              </p>
              {releasedResult.final_remarks && (
                <p className="mt-1 text-muted-foreground">{releasedResult.final_remarks}</p>
              )}
            </div>
          )}
          {!releasedResult && initialReleasedResult && (
            <div className="rounded-md border p-3 text-sm">
              <p>
                Initial result:{" "}
                <Badge variant={initialReleasedResult.initial_result === "pass" ? "success" : "destructive"}>
                  {initialReleasedResult.initial_result}
                </Badge>
              </p>
              {initialReleasedResult.initial_remarks && (
                <p className="mt-1 text-muted-foreground">{initialReleasedResult.initial_remarks}</p>
              )}
              {initialReleasedResult.correction_window_end && (
                <p className="mt-1 text-muted-foreground">
                  You can make corrections until {formatIST(initialReleasedResult.correction_window_end)}. The
                  final status will be released after review.
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Checklist</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {moduleKeys.length === 0 ? (
            <p className="text-sm text-muted-foreground">No modules required for this cycle.</p>
          ) : (
            moduleKeys.map((key) => {
              const exempt = exemptModuleKeys.has(key);
              return (
                <div key={key} className="space-y-1 rounded-md border p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <span
                        className={exempt ? "text-muted-foreground" : completion[key] ? "text-success" : "text-destructive"}
                      >
                        {exempt ? "–" : completion[key] ? "✓" : "✗"}
                      </span>
                      {AUDIT_MODULE_LABELS[key]}
                      {exempt && <Badge variant="secondary">Relaxed</Badge>}
                    </span>
                    {!exempt && !completion[key] && !AUDIT_MODULES_WITHOUT_FILL_IN_LINK.includes(key) && (
                      <Link href={AUDIT_MODULE_LINKS[key]} className="text-primary hover:underline">
                        Go fill it in
                      </Link>
                    )}
                  </div>
                  {instructionsByModule.get(key) && (
                    <p className="text-muted-foreground pl-6 text-xs">{instructionsByModule.get(key)}</p>
                  )}
                  {key === "pdp_tribes" && !exempt && gbWithoutPdpSlot.length > 0 && (
                    <p className="text-destructive pl-6 text-xs">
                      Your GB {gbWithoutPdpSlot.join(", ")} have not picked PDP Slot yet
                    </p>
                  )}
                  {key === "engagement" && requiredEngagementTypes.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pl-6 pt-1">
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
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {questions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Questions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {[...questionsBySection.entries()]
              .sort(([a], [b]) => (a === "" ? -1 : b === "" ? 1 : 0))
              .map(([sectionTitle, sectionQuestions]) => (
              <div key={sectionTitle || "__ungrouped"} className="space-y-4">
                {sectionTitle && <h3 className="text-sm font-semibold">{sectionTitle}</h3>}
                {sectionQuestions.map((q) => (
                  <QuestionField
                    key={q.id}
                    question={q}
                    value={answers[q.id]}
                    onChange={(v) => setAnswer(q.id, v)}
                    cycleId={cycleId}
                    userId={userId}
                    exempt={exemptQuestionIds.has(q.id)}
                  />
                ))}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!isCycleRelaxed && (
        <div className="space-y-2">
          {!canSubmit && cycleActive && (
            <p className="text-sm text-destructive">
              {windowNotOpenYet
                ? `This cycle opens for submissions at ${formatIST(cycleStartDate)}.`
                : windowClosed
                  ? `The submission deadline passed at ${formatIST(submissionDeadline)}.`
                  : correctionNotReleased
                    ? "The initial result hasn't been released yet — corrections aren't open."
                    : correctionWindowNotOpenYet
                      ? `The correction window opens at ${formatIST(initialReleasedResult!.correction_window_start)}.`
                      : correctionWindowClosed
                        ? `The correction window closed at ${formatIST(initialReleasedResult!.correction_window_end)}.`
                        : incompleteCount > 0
                          ? `${incompleteCount} module(s) still need to be completed.`
                          : "Answer all required questions before submitting."}
            </p>
          )}
          <Button onClick={handleSubmit} disabled={!canSubmit || isSubmitting}>
            {isSubmitting ? "Submitting..." : "Submit audit"}
          </Button>
        </div>
      )}
    </div>
  );
}

function QuestionField({
  question,
  value,
  onChange,
  cycleId,
  userId,
  exempt,
}: {
  question: Tables<"audit_questions">;
  value: unknown;
  onChange: (value: unknown) => void;
  cycleId: string;
  userId: string;
  exempt: boolean;
}) {
  const options = Array.isArray(question.options) ? (question.options as string[]) : [];
  const [isUploading, setIsUploading] = useState(false);

  async function handleFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    setIsUploading(true);
    const uploaded: string[] = [];
    let failures = 0;
    for (const file of files) {
      try {
        uploaded.push(await uploadAuditFile(cycleId, question.id, userId, file));
      } catch {
        failures += 1;
      }
    }
    setIsUploading(false);
    if (uploaded.length > 0) {
      const existing = Array.isArray(value) ? (value as string[]) : [];
      onChange([...existing, ...uploaded]);
      toast.success(`${uploaded.length} file${uploaded.length === 1 ? "" : "s"} uploaded`);
    }
    if (failures > 0) {
      toast.error(`Failed to upload ${failures} file${failures === 1 ? "" : "s"}`);
    }
  }

  function removeFile(path: string) {
    const existing = Array.isArray(value) ? (value as string[]) : [];
    onChange(existing.filter((p) => p !== path));
  }

  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-2 text-sm font-medium">
        {question.question_text}
        {question.is_required && !exempt && <span className="text-destructive"> *</span>}
        {exempt && <Badge variant="secondary">Relaxed</Badge>}
      </label>
      {question.question_type === "short_answer" && (
        <Input value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />
      )}
      {question.question_type === "long_answer" && (
        <Textarea value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />
      )}
      {question.question_type === "number" && (
        <Input
          type="number"
          value={(value as number | string) ?? ""}
          onChange={(e) => onChange(e.target.valueAsNumber)}
        />
      )}
      {question.question_type === "file_upload" && (
        <div className="space-y-1.5">
          <Input type="file" multiple onChange={handleFiles} disabled={isUploading} />
          {isUploading && <p className="text-muted-foreground text-xs">Uploading…</p>}
          {Array.isArray(value) && value.length > 0 && (
            <ul className="space-y-1">
              {(value as string[]).map((path) => (
                <li key={path} className="flex items-center justify-between gap-2 text-xs">
                  <FileLink path={path} label={path.split("/").pop() ?? path} resolveUrl={getAuditFileUrl} />
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => removeFile(path)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {(question.question_type === "dropdown" || question.question_type === "multiple_choice") && (
        <Select value={(value as string) ?? undefined} onValueChange={(v) => onChange(v ?? undefined)}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select an option">
              {(v: string | null) => v ?? "Select an option"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {options.map((opt) => (
              <SelectItem key={opt} value={opt}>
                {opt}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {question.question_type === "checkbox" && (
        <div className="space-y-1">
          {options.map((opt) => {
            const selected = Array.isArray(value) ? (value as string[]) : [];
            const checked = selected.includes(opt);
            return (
              <label key={opt} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={checked}
                  onCheckedChange={(v) => {
                    if (v) onChange([...selected, opt]);
                    else onChange(selected.filter((s) => s !== opt));
                  }}
                />
                {opt}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
