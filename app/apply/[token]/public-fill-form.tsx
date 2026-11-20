"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getPublicApplicationFileUrl, submitPublicApplication } from "@/lib/actions/application-public";
import { uploadPublicApplicationFile } from "@/lib/storage";
import { QUESTION_TYPES_WITH_BRANCHING, BRANCH_NEXT, BRANCH_SUBMIT } from "@/lib/validation/applications";
import { QuestionRenderer } from "@/app/(dashboard)/applications/question-renderer";
import type { Tables } from "@/lib/types/database.types";

type Section = Tables<"application_sections">;
type Question = Tables<"application_questions">;

const DETAILS = "__details__";

// The shared-link version of the fill form: a first step for the person's
// name and email (there's no login to take them from), then the form's own
// sections with the same branching as the signed-in form.
export function PublicFillForm({
  token,
  applicationId,
  sections,
  questionsBySection,
}: {
  token: string;
  applicationId: string;
  sections: Section[];
  questionsBySection: Record<string, Question[]>;
}) {
  const orderedSections = useMemo(() => [...sections].sort((a, b) => a.section_order - b.section_order), [sections]);
  const [currentSectionId, setCurrentSectionId] = useState(DETAILS);
  const [history, setHistory] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const onDetails = currentSectionId === DETAILS;
  const currentIndex = orderedSections.findIndex((s) => s.id === currentSectionId);
  const currentSection = orderedSections[currentIndex];
  const currentQuestions = questionsBySection[currentSectionId] ?? [];
  const defaultNextSectionId = orderedSections[currentIndex + 1]?.id ?? null;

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

  const target = onDetails ? (orderedSections[0] ? BRANCH_NEXT : BRANCH_SUBMIT) : resolveTarget();
  const isLastStep = target === BRANCH_SUBMIT;

  function missingRequired(): boolean {
    return currentQuestions.some((q) => {
      if (!q.is_required) return false;
      const v = answers[q.id];
      if (Array.isArray(v)) return v.length === 0;
      return v === undefined || v === null || v === "";
    });
  }

  function go(nextId: string) {
    setHistory((prev) => [...prev, currentSectionId]);
    setCurrentSectionId(nextId);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleNext() {
    if (onDetails) {
      if (!name.trim()) return toast.error("Enter your name");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return toast.error("Enter a valid email address");
      if (orderedSections[0]) return go(orderedSections[0].id);
      return handleSubmit();
    }
    if (missingRequired()) return toast.error("Answer every required question before continuing");
    if (isLastStep) return handleSubmit();
    const nextId = target === BRANCH_NEXT ? defaultNextSectionId : target;
    if (!nextId) return handleSubmit();
    go(nextId);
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
    setIsSubmitting(true);
    try {
      const res = await submitPublicApplication(token, { name, email, answers });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setDone(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      toast.error("Couldn't send your response. Check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (done) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
          <CheckCircle2 className="text-success size-10" />
          <p className="text-lg font-medium">Your response has been submitted</p>
          <p className="text-muted-foreground text-sm">Thank you, {name.trim()}. You can close this page now.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{onDetails ? "Your details" : currentSection?.title}</CardTitle>
        {!onDetails && currentSection?.description && (
          <p className="text-muted-foreground text-sm whitespace-pre-wrap">{currentSection.description}</p>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        {onDetails ? (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="respondent-name">
                Full name <span className="text-destructive">*</span>
              </Label>
              <Input id="respondent-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="respondent-email">
                Email <span className="text-destructive">*</span>
              </Label>
              <Input
                id="respondent-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                maxLength={200}
              />
              <p className="text-muted-foreground text-xs">So the team knows who this response is from.</p>
            </div>
          </>
        ) : (
          currentQuestions.map((q) => (
            <QuestionRenderer
              key={q.id}
              question={q}
              value={answers[q.id]}
              onChange={(v) => setAnswers((prev) => ({ ...prev, [q.id]: v }))}
              applicationId={applicationId}
              userId=""
              uploadFile={(questionId, file) => uploadPublicApplicationFile(token, questionId, file)}
              resolveFileUrl={(path) => getPublicApplicationFileUrl(token, path)}
            />
          ))
        )}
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
