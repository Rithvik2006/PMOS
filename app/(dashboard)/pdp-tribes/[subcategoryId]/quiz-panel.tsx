"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { submitPdpQuizAttempt } from "@/lib/actions/pdp-tribes";
import type { PdpQuizQuestionType } from "@/lib/validation/pdp-tribes";
import type { Tables } from "@/lib/types/database.types";

type PublicQuestion = {
  id: string;
  question_text: string;
  question_type: PdpQuizQuestionType;
  points: number;
  publicOptions: Record<string, unknown>;
};

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function QuestionInput({
  question,
  value,
  onChange,
}: {
  question: PublicQuestion;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const opts = question.publicOptions;

  const shuffledRight = useMemo(() => {
    if (question.question_type !== "matching") return [];
    return shuffle((opts.right as string[]) ?? []);
  }, [question.question_type, opts]);

  switch (question.question_type) {
    case "single_choice": {
      const choices = (opts.choices as string[]) ?? [];
      return (
        <div className="space-y-1">
          {choices.map((c, i) => (
            <label key={i} className="flex items-center gap-2 text-sm">
              <input type="radio" checked={value === i} onChange={() => onChange(i)} className="size-4" />
              {c}
            </label>
          ))}
        </div>
      );
    }
    case "multi_choice": {
      const choices = (opts.choices as string[]) ?? [];
      const selected = new Set((value as number[]) ?? []);
      return (
        <div className="space-y-1">
          {choices.map((c, i) => (
            <label key={i} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={selected.has(i)}
                onCheckedChange={() => {
                  const next = new Set(selected);
                  if (next.has(i)) next.delete(i);
                  else next.add(i);
                  onChange([...next]);
                }}
              />
              {c}
            </label>
          ))}
        </div>
      );
    }
    case "true_false":
      return (
        <div className="flex gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" checked={value === true} onChange={() => onChange(true)} className="size-4" />
            True
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" checked={value === false} onChange={() => onChange(false)} className="size-4" />
            False
          </label>
        </div>
      );
    case "matching": {
      const left = (opts.left as string[]) ?? [];
      const current = (value as string[]) ?? [];
      return (
        <div className="space-y-2">
          {left.map((l, i) => (
            <div key={i} className="flex items-center gap-2 text-sm">
              <span className="w-32 shrink-0">{l}</span>
              <select
                className="border-input bg-background rounded-md border px-2 py-1 text-sm"
                value={current[i] ?? ""}
                onChange={(e) => {
                  const next = [...current];
                  next[i] = e.target.value;
                  onChange(next);
                }}
              >
                <option value="">Select a match</option>
                {shuffledRight.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      );
    }
    case "rating": {
      const min = (opts.min as number) ?? 1;
      const max = (opts.max as number) ?? 5;
      return (
        <Input
          type="number"
          min={min}
          max={max}
          value={(value as number) ?? ""}
          onChange={(e) => onChange(e.target.valueAsNumber)}
          className="w-24"
        />
      );
    }
    case "short_answer":
      return <Input value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;
    default:
      return null;
  }
}

export function QuizPanel({
  enrollmentId,
  questions,
  passThresholdPct,
  lastAttempt,
}: {
  enrollmentId: string;
  questions: PublicQuestion[];
  passThresholdPct: number;
  lastAttempt: Tables<"pdp_quiz_attempts"> | null;
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<{ score: number; maxScore: number; passed: boolean } | null>(null);

  async function handleSubmit() {
    setIsSubmitting(true);
    try {
      const attempt = await submitPdpQuizAttempt(enrollmentId, answers);
      setResult({ score: attempt.score, maxScore: attempt.max_score, passed: attempt.passed });
      if (attempt.passed) {
        toast.success("You passed! Your certificate is being generated.");
        router.refresh();
      } else {
        toast.error("Not quite — you can try again.");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to submit quiz");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Quiz</CardTitle>
        <p className="text-muted-foreground text-sm">Pass threshold: {passThresholdPct}%</p>
      </CardHeader>
      <CardContent className="space-y-4">
        {questions.length === 0 ? (
          <p className="text-muted-foreground text-sm">No quiz configured for this program yet.</p>
        ) : (
          <>
            {lastAttempt && (
              <p className="text-sm">
                Last attempt: {lastAttempt.score}/{lastAttempt.max_score} — {lastAttempt.passed ? "Passed" : "Failed"}
              </p>
            )}
            {result && (
              <p className={result.passed ? "text-success text-sm font-medium" : "text-destructive text-sm font-medium"}>
                {result.score}/{result.maxScore} — {result.passed ? "Passed!" : "Not passed — try again."}
              </p>
            )}
            <div className="space-y-4">
              {questions.map((q) => (
                <div key={q.id} className="space-y-1">
                  <p className="text-sm font-medium">
                    {q.question_text} <span className="text-muted-foreground text-xs">({q.points} pt)</span>
                  </p>
                  <QuestionInput
                    question={q}
                    value={answers[q.id]}
                    onChange={(v) => setAnswers({ ...answers, [q.id]: v })}
                  />
                </div>
              ))}
            </div>
            <Button onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting ? "Submitting..." : "Submit quiz"}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
