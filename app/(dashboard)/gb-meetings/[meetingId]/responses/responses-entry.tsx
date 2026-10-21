"use client";

import { useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Check, Loader2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { saveGbResponse } from "@/lib/actions/gb-meetings";
import { GBM_ANSWER_TYPE_LABELS, ratingRange, type GbmAnswerType } from "@/lib/validation/gb-meetings";

type Question = { id: string; section: string; text: string; type: GbmAnswerType };
type Attendee = { id: string; name: string; team: string };
type Cell = { rating: number | null; yes_no: boolean | null; text_answer: string | null; remarks: string | null };
type SaveState = "saving" | "saved" | "error";

const EMPTY: Cell = { rating: null, yes_no: null, text_answer: null, remarks: null };
const key = (attendeeId: string, questionId: string) => `${attendeeId}:${questionId}`;

function isAnswered(type: GbmAnswerType, c: Cell) {
  if (type === "yes_no") return c.yes_no !== null;
  if (type === "text") return !!c.text_answer?.trim();
  return c.rating !== null;
}

export function ResponsesEntry({
  meetingId,
  questions,
  attendees,
  responses,
  locked,
}: {
  meetingId: string;
  questions: Question[];
  attendees: Attendee[];
  responses: (Cell & { attendee_id: string; meeting_question_id: string })[];
  locked: boolean;
}) {
  const [cells, setCells] = useState<Record<string, Cell>>(() =>
    Object.fromEntries(
      responses.map((r) => [
        key(r.attendee_id, r.meeting_question_id),
        { rating: r.rating, yes_no: r.yes_no, text_answer: r.text_answer, remarks: r.remarks },
      ]),
    ),
  );
  const [saveStates, setSaveStates] = useState<Record<string, SaveState>>({});
  const [mode, setMode] = useState<"question" | "person">("question");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [personIndex, setPersonIndex] = useState(0);
  // Each cell's saves are chained so a fast double-change can't land out of order.
  const queues = useRef<Record<string, Promise<void>>>({});
  // Last value sent per cell, so blurring an untouched field doesn't re-save.
  const lastSent = useRef<Record<string, string>>(
    Object.fromEntries(
      responses.map((r) => [
        key(r.attendee_id, r.meeting_question_id),
        JSON.stringify({ rating: r.rating, yes_no: r.yes_no, text_answer: r.text_answer, remarks: r.remarks }),
      ]),
    ),
  );

  const questionById = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);
  const total = questions.length * attendees.length;
  const answered = attendees.reduce(
    (sum, a) => sum + questions.filter((q) => isAnswered(q.type, cells[key(a.id, q.id)] ?? EMPTY)).length,
    0,
  );

  function update(attendeeId: string, questionId: string, patch: Partial<Cell>, persist = true) {
    const k = key(attendeeId, questionId);
    const next = { ...(cells[k] ?? EMPTY), ...patch };
    setCells((c) => ({ ...c, [k]: next }));
    if (!persist || locked) return;
    const serialized = JSON.stringify(next);
    if (lastSent.current[k] === serialized || (!lastSent.current[k] && serialized === JSON.stringify(EMPTY))) return;
    lastSent.current[k] = serialized;
    setSaveStates((s) => ({ ...s, [k]: "saving" }));
    const run = async () => {
      try {
        await saveGbResponse({ meeting_id: meetingId, attendee_id: attendeeId, meeting_question_id: questionId, ...next });
        setSaveStates((s) => ({ ...s, [k]: "saved" }));
      } catch (e) {
        delete lastSent.current[k];
        setSaveStates((s) => ({ ...s, [k]: "error" }));
        toast.error(e instanceof Error ? e.message : "Failed to save answer");
      }
    };
    queues.current[k] = (queues.current[k] ?? Promise.resolve()).then(run);
  }

  function persistCell(attendeeId: string, questionId: string) {
    update(attendeeId, questionId, {}, true);
  }

  const question = questions[questionIndex];
  const person = attendees[personIndex];

  const sections = useMemo(() => {
    const out: { section: string; questions: Question[] }[] = [];
    for (const q of questions) {
      const last = out[out.length - 1];
      if (last && last.section === q.section) last.questions.push(q);
      else out.push({ section: q.section, questions: [q] });
    }
    return out;
  }, [questions]);

  function renderCell(attendeeId: string, questionId: string) {
    const q = questionById.get(questionId)!;
    const k = key(attendeeId, questionId);
    return (
      <AnswerCell
        type={q.type}
        cell={cells[k] ?? EMPTY}
        saveState={saveStates[k]}
        locked={locked}
        onChange={(patch, persist) => update(attendeeId, questionId, patch, persist)}
        onBlurPersist={() => persistCell(attendeeId, questionId)}
      />
    );
  }

  return (
    <div className="space-y-4">
      {locked && (
        <p className="text-muted-foreground text-sm">
          The report has been generated, so answers are read-only. Use &quot;Reopen for edits&quot; to change them.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="bg-muted inline-flex rounded-md p-0.5 text-sm">
          {(["question", "person"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={cn(
                "rounded px-3 py-1.5 transition-colors",
                mode === m ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m === "question" ? "By question" : "By person"}
            </button>
          ))}
        </div>
        <div className="flex min-w-56 items-center gap-2 text-sm">
          <div className="bg-muted h-2 flex-1 overflow-hidden rounded-full">
            <div className="bg-primary h-full transition-all" style={{ width: `${total ? (answered / total) * 100 : 0}%` }} />
          </div>
          <span className="text-muted-foreground whitespace-nowrap">
            {answered}/{total} answered
          </span>
        </div>
      </div>

      {mode === "question" && question && (
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                aria-label="Previous question"
                disabled={questionIndex === 0}
                onClick={() => setQuestionIndex((i) => i - 1)}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Select value={question.id} onValueChange={(v) => v && setQuestionIndex(questions.findIndex((q) => q.id === v))}>
                <SelectTrigger className="min-w-0 flex-1">
                  <SelectValue>
                    {() => `Q${questionIndex + 1} of ${questions.length} · ${question.section}`}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {questions.map((q, i) => (
                    <SelectItem key={q.id} value={q.id}>
                      Q{i + 1}. {q.text.length > 70 ? `${q.text.slice(0, 70)}…` : q.text}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="icon"
                aria-label="Next question"
                disabled={questionIndex === questions.length - 1}
                onClick={() => setQuestionIndex((i) => i + 1)}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
            <div>
              <p className="text-muted-foreground text-xs uppercase tracking-wide">{question.section}</p>
              <CardTitle className="text-base leading-snug">{question.text}</CardTitle>
              <p className="text-muted-foreground text-xs">{GBM_ANSWER_TYPE_LABELS[question.type]}</p>
            </div>
          </CardHeader>
          <CardContent className="divide-y p-0">
            {attendees.map((a) => (
              <div key={a.id} className="grid gap-2 px-4 py-3 md:grid-cols-[12rem_1fr] md:items-start">
                <div className="text-sm">
                  <p className="font-medium">{a.name}</p>
                  <p className="text-muted-foreground text-xs">{a.team}</p>
                </div>
                {renderCell(a.id, question.id)}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {mode === "person" && person && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                aria-label="Previous person"
                disabled={personIndex === 0}
                onClick={() => setPersonIndex((i) => i - 1)}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Select value={person.id} onValueChange={(v) => v && setPersonIndex(attendees.findIndex((a) => a.id === v))}>
                <SelectTrigger className="min-w-0 flex-1">
                  <SelectValue>{() => `${person.name} · ${person.team} (${personIndex + 1} of ${attendees.length})`}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {attendees.map((a) => {
                    const done = questions.filter((q) => isAnswered(q.type, cells[key(a.id, q.id)] ?? EMPTY)).length;
                    return (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name} · {a.team} ({done}/{questions.length})
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="icon"
                aria-label="Next person"
                disabled={personIndex === attendees.length - 1}
                onClick={() => setPersonIndex((i) => i + 1)}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {sections.map((s) => (
              <div key={s.section} className="space-y-3">
                <h3 className="text-muted-foreground text-xs font-medium uppercase tracking-wide">{s.section}</h3>
                {s.questions.map((q) => (
                  <div key={q.id} className="space-y-2">
                    <p className="text-sm font-medium">{q.text}</p>
                    {renderCell(person.id, q.id)}
                  </div>
                ))}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function AnswerCell({
  type,
  cell,
  saveState,
  locked,
  onChange,
  onBlurPersist,
}: {
  type: GbmAnswerType;
  cell: Cell;
  saveState: SaveState | undefined;
  locked: boolean;
  onChange: (patch: Partial<Cell>, persist: boolean) => void;
  onBlurPersist: () => void;
}) {
  const range = ratingRange(type);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {range &&
          Array.from({ length: range[1] - range[0] + 1 }, (_, i) => range[0] + i).map((n) => (
            <button
              key={n}
              type="button"
              disabled={locked}
              onClick={() => onChange({ rating: cell.rating === n ? null : n }, true)}
              className={cn(
                "size-8 rounded-md border text-sm tabular-nums transition-colors disabled:opacity-60",
                cell.rating === n ? "bg-primary text-primary-foreground border-primary" : "hover:bg-accent",
              )}
              aria-pressed={cell.rating === n}
            >
              {n}
            </button>
          ))}
        {type === "yes_no" &&
          ([true, false] as const).map((v) => (
            <button
              key={String(v)}
              type="button"
              disabled={locked}
              onClick={() => onChange({ yes_no: cell.yes_no === v ? null : v }, true)}
              className={cn(
                "h-8 rounded-md border px-4 text-sm transition-colors disabled:opacity-60",
                cell.yes_no === v ? "bg-primary text-primary-foreground border-primary" : "hover:bg-accent",
              )}
              aria-pressed={cell.yes_no === v}
            >
              {v ? "Yes" : "No"}
            </button>
          ))}
        {type === "text" && (
          <Input
            className="h-8 min-w-48 flex-1 text-sm"
            placeholder="Answer"
            maxLength={2000}
            disabled={locked}
            value={cell.text_answer ?? ""}
            onChange={(e) => onChange({ text_answer: e.target.value }, false)}
            onBlur={onBlurPersist}
          />
        )}
        <SaveIndicator state={saveState} />
      </div>
      <Input
        className="h-8 text-sm"
        placeholder="Remarks (optional)"
        maxLength={2000}
        disabled={locked}
        value={cell.remarks ?? ""}
        onChange={(e) => onChange({ remarks: e.target.value }, false)}
        onBlur={onBlurPersist}
      />
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState | undefined }) {
  if (state === "saving") return <Loader2 className="text-muted-foreground size-4 animate-spin" aria-label="Saving" />;
  if (state === "saved") return <Check className="size-4 text-emerald-600" aria-label="Saved" />;
  if (state === "error") return <AlertCircle className="text-destructive size-4" aria-label="Not saved" />;
  return null;
}
