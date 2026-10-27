"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { markOwnEventAttendance, rsvpToTribeSession } from "@/lib/actions/event-attendance";

type Question = { id: string; question_text: string };
type ExistingResponse = { is_attending: boolean; reason: string | null; answers: Record<string, boolean> };

export function OwnRsvpForm({
  calendarEventId,
  questions,
  existing,
  variant = "senior_manager",
}: {
  calendarEventId: string;
  questions: Question[];
  existing: ExistingResponse | null;
  // A Senior Manager RSVPing for themselves, or a Junior Manager RSVPing to
  // their PDP tribe's session.
  variant?: "senior_manager" | "tribe_jm";
}) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [isAttending, setIsAttending] = useState(existing?.is_attending ?? true);
  const [reason, setReason] = useState(existing?.reason ?? "");
  const [answers, setAnswers] = useState<Record<string, boolean>>(existing?.answers ?? {});

  async function handleSubmit() {
    setIsPending(true);
    try {
      const values = { calendar_event_id: calendarEventId, is_attending: isAttending, reason, answers };
      if (variant === "tribe_jm") await rsvpToTribeSession(values);
      else await markOwnEventAttendance(values);
      toast.success(variant === "tribe_jm" ? "Your RSVP was saved" : "Your attendance was saved");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save your attendance");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-4">
        <span className="font-medium">You</span>
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={isAttending ? "default" : "outline"}
            onClick={() => setIsAttending(true)}
          >
            Attending
          </Button>
          <Button
            type="button"
            size="sm"
            variant={!isAttending ? "destructive" : "outline"}
            onClick={() => setIsAttending(false)}
          >
            Not attending
          </Button>
        </div>
      </div>
      {!isAttending && (
        <Textarea
          placeholder="Why aren't you attending?"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={2}
        />
      )}
      {questions.map((q) => {
        const answer = answers[q.id];
        return (
          <div key={q.id} className="flex items-center justify-between gap-4 pl-2">
            <span className="text-muted-foreground text-sm">{q.question_text}</span>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={answer === true ? "default" : "outline"}
                onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: true }))}
              >
                Yes
              </Button>
              <Button
                type="button"
                size="sm"
                variant={answer === false ? "destructive" : "outline"}
                onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: false }))}
              >
                No
              </Button>
            </div>
          </div>
        );
      })}
      <Button onClick={handleSubmit} disabled={isPending} className="mt-2">
        {variant === "tribe_jm" ? "Save my RSVP" : "Save your attendance"}
      </Button>
    </div>
  );
}
