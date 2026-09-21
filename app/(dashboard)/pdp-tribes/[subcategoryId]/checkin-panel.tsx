"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { submitPdpCheckin } from "@/lib/actions/pdp-tribes";
import type { Tables } from "@/lib/types/database.types";

export function CheckinPanel({
  enrollmentId,
  questions,
  history,
}: {
  enrollmentId: string;
  questions: Tables<"pdp_checkin_questions">[];
  history: Tables<"pdp_checkin_submissions">[];
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit() {
    setIsSubmitting(true);
    try {
      await submitPdpCheckin(enrollmentId, answers);
      toast.success("Check-in submitted");
      setAnswers({});
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to submit check-in");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Check in</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {questions.length === 0 ? (
          <p className="text-muted-foreground text-sm">No check-in questions added yet.</p>
        ) : (
          <>
            <div className="space-y-3">
              {questions.map((q) => (
                <div key={q.id} className="space-y-1">
                  <label className="text-sm font-medium">{q.question_text}</label>
                  {q.help_text && <p className="text-muted-foreground text-xs">{q.help_text}</p>}
                  <Textarea
                    rows={2}
                    value={answers[q.id] ?? ""}
                    onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                  />
                </div>
              ))}
            </div>
            <Button onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting ? "Submitting..." : "Submit check-in"}
            </Button>
          </>
        )}

        {history.length > 0 && (
          <div className="space-y-2 border-t pt-4">
            <p className="text-sm font-medium">Your check-in history</p>
            <ul className="space-y-3">
              {history.map((h) => (
                <li key={h.id} className="rounded-md border p-3 text-sm">
                  <p className="text-muted-foreground text-xs">{new Date(h.submitted_at).toLocaleString()}</p>
                  {questions.map((q) => {
                    const answer = (h.answers as Record<string, string>)[q.id];
                    if (!answer) return null;
                    return (
                      <p key={q.id} className="mt-1">
                        <span className="font-medium">{q.question_text}:</span> {answer}
                      </p>
                    );
                  })}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
