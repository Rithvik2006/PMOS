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
import { AUDIT_MODULE_LABELS, AUDIT_MODULE_LINKS, type AuditModuleKey } from "@/lib/audit-modules";
import type { Tables } from "@/lib/types/database.types";

const STATUS_LABEL: Record<string, string> = {
  not_submitted: "Not submitted",
  submitted: "Submitted",
  correction_required: "Correction required",
  resubmitted: "Resubmitted",
};

const STATUS_VARIANT: Record<string, "default" | "outline" | "secondary" | "destructive"> = {
  not_submitted: "outline",
  submitted: "default",
  correction_required: "destructive",
  resubmitted: "secondary",
};

export function AuditSubmissionView({
  cycleId,
  cycleActive,
  moduleKeys,
  completion,
  questions,
  submissionStatus,
  initialAnswers,
  releasedResult,
  initialReleasedResult,
}: {
  cycleId: string;
  cycleActive: boolean;
  moduleKeys: AuditModuleKey[];
  completion: Record<string, boolean>;
  questions: Tables<"audit_questions">[];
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
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, unknown>>(initialAnswers);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const incompleteCount = moduleKeys.filter((key) => !completion[key]).length;
  const missingRequired = questions.filter((q) => {
    if (!q.is_required) return false;
    const value = answers[q.id];
    if (Array.isArray(value)) return value.length === 0;
    return value === undefined || value === null || value === "";
  });
  const canSubmit = cycleActive && incompleteCount === 0 && missingRequired.length === 0;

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
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Your submission</CardTitle>
          <Badge variant={STATUS_VARIANT[submissionStatus]}>{STATUS_LABEL[submissionStatus]}</Badge>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm text-muted-foreground">
            Complete every required module below and answer the questions, then submit.
          </p>
          {releasedResult && (
            <div className="rounded-md border p-3 text-sm">
              <p>
                Final result:{" "}
                <Badge variant={releasedResult.final_result === "pass" ? "default" : "destructive"}>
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
                <Badge variant={initialReleasedResult.initial_result === "pass" ? "default" : "destructive"}>
                  {initialReleasedResult.initial_result}
                </Badge>
              </p>
              {initialReleasedResult.initial_remarks && (
                <p className="mt-1 text-muted-foreground">{initialReleasedResult.initial_remarks}</p>
              )}
              {initialReleasedResult.correction_window_end && (
                <p className="mt-1 text-muted-foreground">
                  You can make corrections until{" "}
                  {new Date(initialReleasedResult.correction_window_end).toLocaleString()}. The final status will be
                  released after review.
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
            moduleKeys.map((key) => (
              <div key={key} className="flex items-center justify-between rounded-md border p-3 text-sm">
                <span className="flex items-center gap-2">
                  <span
                    className={
                      completion[key]
                        ? "text-green-600 dark:text-green-400"
                        : "text-destructive"
                    }
                  >
                    {completion[key] ? "✓" : "✗"}
                  </span>
                  {AUDIT_MODULE_LABELS[key]}
                </span>
                {!completion[key] && (
                  <Link href={AUDIT_MODULE_LINKS[key]} className="text-primary hover:underline">
                    Go fill it in
                  </Link>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {questions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Questions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {questions.map((q) => (
              <QuestionField key={q.id} question={q} value={answers[q.id]} onChange={(v) => setAnswer(q.id, v)} />
            ))}
          </CardContent>
        </Card>
      )}

      <div className="space-y-2">
        {!canSubmit && cycleActive && (
          <p className="text-sm text-destructive">
            {incompleteCount > 0
              ? `${incompleteCount} module(s) still need to be completed.`
              : "Answer all required questions before submitting."}
          </p>
        )}
        <Button onClick={handleSubmit} disabled={!canSubmit || isSubmitting}>
          {isSubmitting ? "Submitting..." : "Submit audit"}
        </Button>
      </div>
    </div>
  );
}

function QuestionField({
  question,
  value,
  onChange,
}: {
  question: Tables<"audit_questions">;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const options = Array.isArray(question.options) ? (question.options as string[]) : [];

  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium">
        {question.question_text}
        {question.is_required && <span className="text-destructive"> *</span>}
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
        <Input
          placeholder="Link to the file (Drive, etc.)"
          value={(value as string) ?? ""}
          onChange={(e) => onChange(e.target.value)}
        />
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
