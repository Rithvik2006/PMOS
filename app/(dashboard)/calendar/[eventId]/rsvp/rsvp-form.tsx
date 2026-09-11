"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { markEventAttendance } from "@/lib/actions/event-attendance";

type Member = { id: string; full_name: string };
type Question = { id: string; question_text: string };
type ExistingResponse = { is_attending: boolean; reason: string | null; answers: Record<string, boolean> };

export function RsvpForm({
  calendarEventId,
  members,
  questions,
  existing,
}: {
  calendarEventId: string;
  members: Member[];
  questions: Question[];
  existing: Record<string, ExistingResponse>;
}) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [attending, setAttending] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const m of members) initial[m.id] = existing[m.id]?.is_attending ?? true;
    return initial;
  });
  const [reasons, setReasons] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const m of members) initial[m.id] = existing[m.id]?.reason ?? "";
    return initial;
  });
  const [answers, setAnswers] = useState<Record<string, Record<string, boolean>>>(() => {
    const initial: Record<string, Record<string, boolean>> = {};
    for (const m of members) initial[m.id] = existing[m.id]?.answers ?? {};
    return initial;
  });

  function setAnswer(memberId: string, questionId: string, value: boolean) {
    setAnswers((prev) => ({ ...prev, [memberId]: { ...prev[memberId], [questionId]: value } }));
  }

  async function handleSubmit() {
    setIsPending(true);
    try {
      const entries = members.map((m) => ({
        team_member_id: m.id,
        is_attending: attending[m.id] ?? true,
        reason: reasons[m.id] ?? "",
        answers: answers[m.id] ?? {},
      }));
      await markEventAttendance({ calendar_event_id: calendarEventId, entries });
      toast.success("Attendance saved");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save attendance");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="space-y-4">
      {members.map((m) => {
        const isAttending = attending[m.id] ?? true;
        const memberAnswers = answers[m.id] ?? {};
        return (
          <div key={m.id} className="space-y-2 border-b pb-4 last:border-b-0 last:pb-0">
            <div className="flex items-center justify-between gap-4">
              <span className="font-medium">{m.full_name}</span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={isAttending ? "default" : "outline"}
                  onClick={() => setAttending((prev) => ({ ...prev, [m.id]: true }))}
                >
                  Attending
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={!isAttending ? "destructive" : "outline"}
                  onClick={() => setAttending((prev) => ({ ...prev, [m.id]: false }))}
                >
                  Not attending
                </Button>
              </div>
            </div>
            {!isAttending && (
              <Textarea
                placeholder="Why aren't they attending?"
                value={reasons[m.id] ?? ""}
                onChange={(e) => setReasons((prev) => ({ ...prev, [m.id]: e.target.value }))}
                rows={2}
              />
            )}
            {questions.map((q) => {
              const answer = memberAnswers[q.id];
              return (
                <div key={q.id} className="flex items-center justify-between gap-4 pl-2">
                  <span className="text-muted-foreground text-sm">{q.question_text}</span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={answer === true ? "default" : "outline"}
                      onClick={() => setAnswer(m.id, q.id, true)}
                    >
                      Yes
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={answer === false ? "destructive" : "outline"}
                      onClick={() => setAnswer(m.id, q.id, false)}
                    >
                      No
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
      <Button onClick={handleSubmit} disabled={isPending}>
        Save attendance
      </Button>
    </div>
  );
}
