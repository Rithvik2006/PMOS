"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { submitApplication, updateOwnSubmission } from "@/lib/actions/applications";
import { QUESTION_TYPES_WITH_BRANCHING, BRANCH_NEXT, BRANCH_SUBMIT } from "@/lib/validation/applications";
import { QuestionRenderer } from "../../question-renderer";
import type { Tables } from "@/lib/types/database.types";

type Section = Tables<"application_sections">;
type Question = Tables<"application_questions">;

export function FillForm({
  applicationId,
  userId,
  sections,
  questionsBySection,
  existingSubmissionId,
  initialAnswers,
}: {
  applicationId: string;
  userId: string;
  sections: Section[];
  questionsBySection: Record<string, Question[]>;
  existingSubmissionId: string | null;
  initialAnswers: Record<string, unknown>;
}) {
  const router = useRouter();
  const orderedSections = useMemo(
    () => [...sections].sort((a, b) => a.section_order - b.section_order),
    [sections],
  );
  const [currentSectionId, setCurrentSectionId] = useState(orderedSections[0]?.id ?? "");
  const [history, setHistory] = useState<string[]>([]);
  const [answers, setAnswers] = useState<Record<string, unknown>>(initialAnswers);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const currentIndex = orderedSections.findIndex((s) => s.id === currentSectionId);
  const currentSection = orderedSections[currentIndex];
  const currentQuestions = questionsBySection[currentSectionId] ?? [];
  const defaultNextSectionId = orderedSections[currentIndex + 1]?.id ?? null;

  function setAnswer(questionId: string, value: unknown) {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  }

  // A branching question in the current section (if any) that's been
  // answered decides where "Next" goes — mirrors Google Forms, where only
  // one such question realistically matters per section. Falling through,
  // the section's own "after this section" setting applies (e.g. a
  // terminal branch that should submit instead of falling into the next
  // section in document order); only then does natural document order win.
  function resolveTarget(): string {
    for (const q of currentQuestions) {
      if (!QUESTION_TYPES_WITH_BRANCHING.has(q.question_type) || !q.branching) continue;
      const branching = q.branching as Record<string, string>;
      const answer = answers[q.id];
      if (typeof answer === "string" && answer in branching) return branching[answer];
      if ("__default__" in branching) return branching.__default__;
    }
    if (currentSection?.default_next) return currentSection.default_next;
    return defaultNextSectionId ? BRANCH_NEXT : BRANCH_SUBMIT;
  }

  const target = resolveTarget();
  const isLastStep = target === BRANCH_SUBMIT;

  function missingRequired(): boolean {
    return currentQuestions.some((q) => {
      if (!q.is_required) return false;
      const v = answers[q.id];
      if (Array.isArray(v)) return v.length === 0;
      return v === undefined || v === null || v === "";
    });
  }

  function handleNext() {
    if (missingRequired()) {
      toast.error("Answer every required question before continuing");
      return;
    }
    if (isLastStep) {
      handleSubmit();
      return;
    }
    const nextId = target === BRANCH_NEXT ? defaultNextSectionId : target;
    if (!nextId) {
      handleSubmit();
      return;
    }
    setHistory((prev) => [...prev, currentSectionId]);
    setCurrentSectionId(nextId);
  }

  function handleBack() {
    setHistory((prev) => {
      const next = [...prev];
      const last = next.pop();
      if (last) setCurrentSectionId(last);
      return next;
    });
  }

  async function handleSubmit() {
    if (missingRequired()) {
      toast.error("Answer every required question before submitting");
      return;
    }
    setIsSubmitting(true);
    try {
      if (existingSubmissionId) {
        await updateOwnSubmission(existingSubmissionId, answers);
        toast.success("Response updated");
      } else {
        await submitApplication(applicationId, answers);
        toast.success("Application submitted");
      }
      router.push("/applications");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to submit");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!currentSection) {
    return <p className="text-muted-foreground text-sm">This application has no sections yet.</p>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{currentSection.title}</CardTitle>
        {currentSection.description && <p className="text-muted-foreground text-sm">{currentSection.description}</p>}
      </CardHeader>
      <CardContent className="space-y-6">
        {currentQuestions.map((q) => (
          <QuestionRenderer
            key={q.id}
            question={q}
            value={answers[q.id]}
            onChange={(v) => setAnswer(q.id, v)}
            applicationId={applicationId}
            userId={userId}
          />
        ))}
        <div className="flex items-center justify-between pt-2">
          <Button type="button" variant="outline" onClick={handleBack} disabled={history.length === 0 || isSubmitting}>
            Back
          </Button>
          <Button type="button" onClick={handleNext} disabled={isSubmitting}>
            {isSubmitting ? "Submitting..." : isLastStep ? "Submit" : "Next"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
