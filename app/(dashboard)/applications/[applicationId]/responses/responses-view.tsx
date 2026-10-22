"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FileLink } from "@/components/shared/file-link";
import { getApplicationFileUrl } from "@/lib/storage";
import { downloadCsv } from "@/lib/csv-export";
import { formatIST } from "@/lib/date";
import { cn } from "@/lib/utils";
import { setSubmissionOutcome } from "@/lib/actions/applications";
import {
  APPLICATION_OUTCOMES,
  APPLICATION_OUTCOME_COLORS,
  APPLICATION_OUTCOME_LABELS,
  selectionStats,
  type ApplicationOutcome,
} from "@/lib/applications/outcome";
import { QuestionRenderer } from "../../question-renderer";
import type { Tables } from "@/lib/types/database.types";

// Google-Forms-style responses: Summary (a chart or answer list per
// question), Question (every distinct answer to one question, with who
// gave it) and Individual (one full response at a time).

type Question = Tables<"application_questions">;
type Section = Pick<Tables<"application_sections">, "id" | "title" | "description">;
export type ResponseRow = {
  id: string;
  name: string;
  role: string;
  attempt: number;
  submittedAt: string;
  updatedAt: string;
  answers: Record<string, unknown>;
  person: string; // one applicant across attempts
  outcome: ApplicationOutcome | null; // null = pending
  outcomeNote: string | null;
};

const COLORS = ["#4285F4", "#DB4437", "#F4B400", "#0F9D58", "#AB47BC", "#00ACC1", "#FF7043", "#9E9D24", "#5C6BC0", "#F06292"];
type Tab = "summary" | "question" | "individual";

const isEmpty = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);

function answerText(question: Question, v: unknown): string {
  if (isEmpty(v)) return "";
  if (Array.isArray(v)) {
    return question.question_type === "file_upload"
      ? (v as string[]).map((p) => p.split("/").pop() ?? p).join("; ")
      : (v as unknown[]).map(String).join("; ");
  }
  return String(v);
}

function choiceOptions(question: Question) {
  return Array.isArray(question.options) ? (question.options as string[]) : [];
}

function ratingMax(question: Question) {
  return question.options && typeof question.options === "object" && !Array.isArray(question.options)
    ? ((question.options as { max?: number }).max ?? 5)
    : 5;
}

// Counts per option (choices), per value (rating) — including answers that
// aren't in the option list any more, so nothing silently disappears.
function tally(question: Question, responses: ResponseRow[]) {
  const counts = new Map<string, number>();
  const base =
    question.question_type === "rating"
      ? Array.from({ length: ratingMax(question) }, (_, i) => String(i + 1))
      : choiceOptions(question);
  for (const o of base) counts.set(o, 0);
  for (const r of responses) {
    const v = r.answers[question.id];
    if (isEmpty(v)) continue;
    const values = Array.isArray(v) ? (v as unknown[]).map(String) : [String(v)];
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()].map(([label, count]) => ({ label, count }));
}

// ---------- Summary charts ----------

function Pie({ rows, total }: { rows: { label: string; count: number }[]; total: number }) {
  const slices = rows.filter((r) => r.count > 0);
  // Start angle of each slice = sum of the sweeps before it (from 12 o'clock).
  const sweeps = slices.map((s) => (s.count / total) * Math.PI * 2);
  const starts = sweeps.map((_, i) => -Math.PI / 2 + sweeps.slice(0, i).reduce((sum, v) => sum + v, 0));
  const arcs = slices.map((s, i) => {
    const sweep = sweeps[i];
    const start = starts[i];
    const end = start + sweep;
    const large = sweep > Math.PI ? 1 : 0;
    const p = (a: number) => [100 + 90 * Math.cos(a), 100 + 90 * Math.sin(a)];
    const [x1, y1] = p(start);
    const [x2, y2] = p(end);
    const mid = start + sweep / 2;
    const path =
      slices.length === 1
        ? "M 100 10 A 90 90 0 1 1 99.99 10 Z"
        : `M 100 100 L ${x1} ${y1} A 90 90 0 ${large} 1 ${x2} ${y2} Z`;
    return { path, color: COLORS[rows.indexOf(s) % COLORS.length], pct: Math.round((s.count / total) * 100), mid, key: s.label + i };
  });
  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
      <svg viewBox="0 0 200 200" className="size-48 shrink-0" role="img" aria-label="Answer breakdown">
        {arcs.map((a) => (
          <g key={a.key}>
            <path d={a.path} fill={a.color} stroke="var(--card)" strokeWidth="1.5" />
            {a.pct >= 6 && (
              <text
                x={100 + 58 * Math.cos(a.mid)}
                y={100 + 58 * Math.sin(a.mid)}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#fff"
                fontSize="13"
                fontWeight="600"
              >
                {a.pct}%
              </text>
            )}
          </g>
        ))}
      </svg>
      <ul className="space-y-1.5 text-sm">
        {rows.map((r, i) => (
          <li key={r.label} className="flex items-center gap-2">
            <span className="inline-block size-3 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
            <span>{r.label}</span>
            <span className="text-muted-foreground tabular-nums">
              {r.count} ({total ? Math.round((r.count / total) * 100) : 0}%)
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HorizontalBars({ rows, total }: { rows: { label: string; count: number }[]; total: number }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[minmax(0,35%)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate" title={r.label}>
            {r.label}
          </span>
          <div className="h-6 rounded-sm bg-[#4285F4]/10">
            <div className="h-full rounded-sm bg-[#4285F4]" style={{ width: `${(r.count / max) * 100}%` }} />
          </div>
          <span className="text-muted-foreground min-w-20 text-right text-xs tabular-nums">
            {r.count} ({total ? Math.round((r.count / total) * 100) : 0}%)
          </span>
        </div>
      ))}
    </div>
  );
}

function Columns({ rows }: { rows: { label: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="space-y-1">
      <div className="flex h-44 items-end gap-2 border-b">
        {rows.map((r) => (
          <div key={r.label} className="flex h-full flex-1 flex-col items-center justify-end">
            {r.count > 0 && <span className="text-muted-foreground text-xs tabular-nums">{r.count}</span>}
            <div className="w-full max-w-12 rounded-t-sm bg-[#4285F4]" style={{ height: `${(r.count / max) * 85}%` }} />
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        {rows.map((r) => (
          <span key={r.label} className="text-muted-foreground flex-1 text-center text-xs">
            {r.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function TextAnswers({ question, responses }: { question: Question; responses: ResponseRow[] }) {
  // Identical answers grouped (case/space-insensitive), most common first.
  const groups = new Map<string, { text: string; count: number }>();
  for (const r of responses) {
    const v = r.answers[question.id];
    if (isEmpty(v)) continue;
    const text = String(v).trim();
    const key = text.toLowerCase().replace(/\s+/g, " ");
    const g = groups.get(key) ?? { text, count: 0 };
    g.count += 1;
    groups.set(key, g);
  }
  const list = [...groups.values()].sort((a, b) => b.count - a.count);
  return (
    <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
      {list.map((g) => (
        <div key={g.text} className="bg-muted/60 flex items-start justify-between gap-3 rounded-md px-3 py-2 text-sm">
          <p className="whitespace-pre-wrap">{question.question_type === "date" ? formatDate(g.text) : g.text}</p>
          {g.count > 1 && <span className="text-muted-foreground shrink-0 text-xs tabular-nums">×{g.count}</span>}
        </div>
      ))}
    </div>
  );
}

function formatDate(value: string) {
  const d = new Date(`${value}T00:00:00`);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function FileAnswers({ question, responses }: { question: Question; responses: ResponseRow[] }) {
  const rows = responses.filter((r) => !isEmpty(r.answers[question.id]));
  return (
    <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
      {rows.map((r) => (
        <div key={r.id} className="bg-muted/60 rounded-md px-3 py-2 text-sm">
          <p className="text-muted-foreground text-xs">{r.name}</p>
          <ul className="space-y-0.5">
            {(r.answers[question.id] as string[]).map((path) => (
              <li key={path}>
                <FileLink path={path} label={path.split("/").pop() ?? path} resolveUrl={getApplicationFileUrl} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function QuestionSummary({ question, responses }: { question: Question; responses: ResponseRow[] }) {
  const answered = responses.filter((r) => !isEmpty(r.answers[question.id])).length;
  const type = question.question_type;
  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <div>
          <p className="font-medium">{question.question_text}</p>
          <p className="text-muted-foreground text-xs">
            {answered} response{answered === 1 ? "" : "s"}
          </p>
        </div>
        {answered === 0 ? (
          <p className="text-muted-foreground text-sm">No responses yet for this question.</p>
        ) : type === "single_choice" || type === "dropdown" ? (
          <Pie rows={tally(question, responses)} total={answered} />
        ) : type === "multiple_select" ? (
          <HorizontalBars rows={tally(question, responses)} total={answered} />
        ) : type === "rating" ? (
          <Columns rows={tally(question, responses)} />
        ) : type === "file_upload" ? (
          <FileAnswers question={question} responses={responses} />
        ) : (
          <TextAnswers question={question} responses={responses} />
        )}
      </CardContent>
    </Card>
  );
}

// ---------- Outcomes ----------

function OutcomeBadge({ outcome }: { outcome: ApplicationOutcome | null }) {
  const key = outcome ?? "pending";
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium"
      style={{ borderColor: APPLICATION_OUTCOME_COLORS[key], color: outcome ? APPLICATION_OUTCOME_COLORS[key] : undefined }}
    >
      <span className="size-2 rounded-full" style={{ background: APPLICATION_OUTCOME_COLORS[key] }} />
      {APPLICATION_OUTCOME_LABELS[key]}
    </span>
  );
}

function OutcomeSelect({
  value,
  disabled,
  onChange,
}: {
  value: ApplicationOutcome | null;
  disabled?: boolean;
  onChange: (v: ApplicationOutcome | null) => void;
}) {
  return (
    <Select
      value={value ?? "pending"}
      disabled={disabled}
      onValueChange={(v) => v && onChange(v === "pending" ? null : (v as ApplicationOutcome))}
    >
      <SelectTrigger className="w-40" aria-label="Outcome">
        <SelectValue>{() => <OutcomeBadge outcome={value} />}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {(["pending", ...APPLICATION_OUTCOMES] as const).map((o) => (
          <SelectItem key={o} value={o}>
            {APPLICATION_OUTCOME_LABELS[o]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

type SaveOutcome = (r: ResponseRow, outcome: ApplicationOutcome | null, note: string | null) => void;

function SelectionSummary({
  responses,
  canMark,
  onSave,
  savingId,
}: {
  responses: ResponseRow[];
  canMark: boolean;
  onSave: SaveOutcome;
  savingId: string | null;
}) {
  const stats = selectionStats(responses);
  const rows = [
    { key: "selected", count: stats.selected },
    { key: "waitlisted", count: stats.waitlisted },
    { key: "not_selected", count: stats.notSelected },
    { key: "withdrew", count: stats.withdrew },
    { key: "pending", count: stats.pending },
  ] as const;
  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <div>
          <p className="font-medium">Selection outcome</p>
          <p className="text-muted-foreground text-xs">
            What happened after this form · {stats.applicants} applicant{stats.applicants === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="text-3xl font-semibold tabular-nums" style={{ color: APPLICATION_OUTCOME_COLORS.selected }}>
            {stats.selectionRatio === null ? "—" : `${stats.selectionRatio}%`}
          </p>
          <p className="text-muted-foreground text-sm">
            selection ratio · {stats.selected} of {stats.applicants} selected
          </p>
        </div>
        <div className="bg-muted flex h-3 w-full overflow-hidden rounded-full">
          {rows.map((r) =>
            r.count > 0 ? (
              <div
                key={r.key}
                title={`${APPLICATION_OUTCOME_LABELS[r.key]}: ${r.count}`}
                style={{ width: `${(r.count / Math.max(1, stats.applicants)) * 100}%`, background: APPLICATION_OUTCOME_COLORS[r.key] }}
              />
            ) : null,
          )}
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {rows.map((r) => (
            <li key={r.key} className="flex items-center gap-2">
              <span className="size-3 rounded-full" style={{ background: APPLICATION_OUTCOME_COLORS[r.key] }} />
              {APPLICATION_OUTCOME_LABELS[r.key]}
              <span className="text-muted-foreground tabular-nums">{r.count}</span>
            </li>
          ))}
        </ul>
        {canMark && (
          <details className="rounded-md border">
            <summary className="hover:bg-muted/50 cursor-pointer px-4 py-2.5 text-sm font-medium">Mark outcomes</summary>
            <ul className="divide-y border-t">
              {responses.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm">
                      {r.name}
                      {r.attempt > 1 && <span className="text-muted-foreground"> (attempt {r.attempt})</span>}
                    </p>
                    <p className="text-muted-foreground text-xs">{r.role}</p>
                  </div>
                  <OutcomeSelect value={r.outcome} disabled={savingId === r.id} onChange={(v) => onSave(r, v, r.outcomeNote)} />
                </li>
              ))}
            </ul>
          </details>
        )}
      </CardContent>
    </Card>
  );
}

function OutcomeEditor({
  response,
  canMark,
  onSave,
  saving,
}: {
  response: ResponseRow;
  canMark: boolean;
  onSave: SaveOutcome;
  saving: boolean;
}) {
  const [note, setNote] = useState(response.outcomeNote ?? "");
  if (!canMark) {
    return (
      <div className="flex flex-wrap items-center gap-2 pt-2 text-sm">
        <span className="text-muted-foreground">Outcome:</span>
        <OutcomeBadge outcome={response.outcome} />
        {response.outcomeNote && <span className="text-muted-foreground">{response.outcomeNote}</span>}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2 pt-3">
      <span className="text-muted-foreground text-sm">Outcome</span>
      <OutcomeSelect value={response.outcome} disabled={saving} onChange={(v) => onSave(response, v, note)} />
      <Input
        value={note}
        maxLength={500}
        placeholder="Note (optional, e.g. role given)"
        aria-label="Outcome note"
        className="h-9 min-w-48 flex-1"
        disabled={saving || response.outcome === null}
        onChange={(e) => setNote(e.target.value)}
        onBlur={() => {
          if (response.outcome && (response.outcomeNote ?? "") !== note.trim()) onSave(response, response.outcome, note);
        }}
      />
    </div>
  );
}

// ---------- Question tab ----------

function QuestionBreakdown({
  question,
  responses,
  formMarked,
}: {
  question: Question;
  responses: ResponseRow[];
  formMarked: boolean;
}) {
  const type = question.question_type;
  const groups = new Map<string, { label: string; people: ResponseRow[] }>();
  const add = (label: string, person: ResponseRow) => {
    const key = type === "short_answer" || type === "long_answer" ? label.trim().toLowerCase().replace(/\s+/g, " ") : label;
    const g = groups.get(key) ?? { label, people: [] };
    g.people.push(person);
    groups.set(key, g);
  };
  const skipped: ResponseRow[] = [];
  for (const r of responses) {
    const v = r.answers[question.id];
    if (isEmpty(v)) {
      skipped.push(r);
      continue;
    }
    if (type === "file_upload") add((v as string[]).map((p) => p.split("/").pop() ?? p).join(", "), r);
    else if (Array.isArray(v)) (v as unknown[]).forEach((x) => add(String(x), r));
    else add(type === "date" ? formatDate(String(v)) : String(v), r);
  }
  let list = [...groups.values()];
  if (type === "rating") list.sort((a, b) => Number(b.label) - Number(a.label));
  else if (type === "single_choice" || type === "dropdown" || type === "multiple_select") {
    const order = choiceOptions(question);
    list.sort((a, b) => (order.indexOf(a.label) + 1 || 999) - (order.indexOf(b.label) + 1 || 999));
  } else list.sort((a, b) => b.people.length - a.people.length);
  list = list.filter((g) => g.people.length > 0);

  return (
    <div className="space-y-3">
      {list.length === 0 && (
        <Card>
          <CardContent className="text-muted-foreground p-6 text-sm">No one has answered this question yet.</CardContent>
        </Card>
      )}
      {list.map((g) => {
        // Selection ratio among the people who gave this answer, once the
        // form's outcomes are being marked.
        const stats = selectionStats(g.people, { requireMarked: false });
        return (
          <Card key={g.label}>
            <CardContent className="space-y-2 p-5">
              <div className="flex items-start justify-between gap-4">
                <p className="whitespace-pre-wrap">{type === "rating" ? `${g.label} / ${ratingMax(question)}` : g.label}</p>
                <div className="shrink-0 text-right text-sm">
                  <p className="text-muted-foreground">
                    {g.people.length} response{g.people.length === 1 ? "" : "s"}
                  </p>
                  {formMarked && (
                    <p className="text-xs" style={{ color: stats.selected ? APPLICATION_OUTCOME_COLORS.selected : undefined }}>
                      {stats.selected} of {stats.applicants} selected
                      {stats.selectionRatio !== null && ` (${stats.selectionRatio}%)`}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {g.people.map((p, i) => (
                  <span
                    key={p.id + i}
                    title={APPLICATION_OUTCOME_LABELS[p.outcome ?? "pending"]}
                    className="bg-muted inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs"
                  >
                    <span className="size-1.5 rounded-full" style={{ background: APPLICATION_OUTCOME_COLORS[p.outcome ?? "pending"] }} />
                    {p.name}
                  </span>
                ))}
              </div>
            </CardContent>
          </Card>
        );
      })}
      {skipped.length > 0 && (
        <p className="text-muted-foreground px-1 text-xs">
          No answer ({skipped.length}): {skipped.map((r) => r.name).join(", ")}
        </p>
      )}
    </div>
  );
}

// ---------- Main view ----------

function Pager({
  index,
  count,
  onChange,
  children,
}: {
  index: number;
  count: number;
  onChange: (i: number) => void;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-2 p-3">
        <div className="min-w-0 flex-1">{children}</div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Previous" disabled={index <= 0} onClick={() => onChange(index - 1)}>
            <ChevronLeft className="size-4" />
          </Button>
          <span className="text-muted-foreground min-w-16 text-center text-sm tabular-nums">
            {count ? index + 1 : 0} of {count}
          </span>
          <Button variant="ghost" size="icon" aria-label="Next" disabled={index >= count - 1} onClick={() => onChange(index + 1)}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function ResponsesView({
  applicationId,
  applicationTitle,
  sections,
  questions,
  responses: initialResponses,
  userId,
  canMarkOutcome,
  initialTab,
  initialResponseId,
}: {
  applicationId: string;
  applicationTitle: string;
  sections: Section[];
  questions: Question[];
  responses: ResponseRow[];
  userId: string;
  canMarkOutcome: boolean;
  initialTab: Tab;
  initialResponseId?: string;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  // Outcome edits show straight away; the server action persists them.
  const [overrides, setOverrides] = useState<Record<string, { outcome: ApplicationOutcome | null; note: string | null }>>({});
  const responses = useMemo(
    () =>
      initialResponses.map((r) =>
        overrides[r.id] ? { ...r, outcome: overrides[r.id].outcome, outcomeNote: overrides[r.id].note } : r,
      ),
    [initialResponses, overrides],
  );
  const [savingId, setSavingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const stats = selectionStats(responses);

  const saveOutcome: SaveOutcome = (r, outcome, note) => {
    const cleanNote = outcome && note?.trim() ? note.trim() : null;
    const previous = { outcome: r.outcome, note: r.outcomeNote };
    setOverrides((o) => ({ ...o, [r.id]: { outcome, note: cleanNote } }));
    setSavingId(r.id);
    startTransition(async () => {
      try {
        await setSubmissionOutcome(r.id, outcome, cleanNote);
        toast.success(`${r.name}: ${APPLICATION_OUTCOME_LABELS[outcome ?? "pending"]}`);
      } catch (e) {
        setOverrides((o) => ({ ...o, [r.id]: previous }));
        toast.error(e instanceof Error ? e.message : "Could not save the outcome");
      } finally {
        setSavingId(null);
      }
    });
  };
  const [questionIndex, setQuestionIndex] = useState(0);
  const [responseIndex, setResponseIndex] = useState(() =>
    Math.max(0, responses.findIndex((r) => r.id === initialResponseId)),
  );
  const question = questions[questionIndex];
  const response = responses[responseIndex];

  const questionsBySection = useMemo(() => {
    const map = new Map<string, Question[]>();
    for (const q of questions) map.set(q.section_id, [...(map.get(q.section_id) ?? []), q]);
    return map;
  }, [questions]);

  function handleCsv() {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const header = ["Timestamp", "Name", "Role", "Attempt", "Outcome", "Outcome note", ...questions.map((q) => q.question_text)];
    const lines = [header.map(esc).join(",")];
    for (const r of responses) {
      lines.push(
        [
          formatIST(r.submittedAt),
          r.name,
          r.role,
          String(r.attempt),
          APPLICATION_OUTCOME_LABELS[r.outcome ?? "pending"],
          r.outcomeNote ?? "",
          ...questions.map((q) => answerText(q, r.answers[q.id]))]
          .map(esc)
          .join(","),
      );
    }
    downloadCsv(`${applicationTitle} - responses.csv`, "﻿" + lines.join("\n"));
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4 p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-5">
            <div>
              <h2 className="text-2xl font-normal tracking-tight">
                {responses.length} response{responses.length === 1 ? "" : "s"}
              </h2>
              {responses.length > 0 && (
                <p className="text-muted-foreground text-sm">
                  {stats.marked ? (
                    <>
                      {stats.selected} of {stats.applicants} applicant{stats.applicants === 1 ? "" : "s"} selected
                      {stats.selectionRatio !== null && ` (${stats.selectionRatio}%)`}
                      {stats.pending > 0 && ` · ${stats.pending} pending`}
                    </>
                  ) : (
                    `${stats.applicants} applicant${stats.applicants === 1 ? "" : "s"} · outcomes not marked yet`
                  )}
                </p>
              )}
            </div>
            <Button variant="outline" size="sm" onClick={handleCsv} disabled={responses.length === 0}>
              <Download className="size-4" />
              Download CSV
            </Button>
          </div>
          <div role="tablist" className="flex justify-center gap-2 border-t sm:gap-8">
            {(["summary", "question", "individual"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={cn(
                  "-mb-px border-b-[3px] px-4 py-3 text-sm font-medium capitalize transition-colors",
                  tab === t ? "border-primary text-primary" : "text-muted-foreground hover:text-foreground border-transparent",
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {responses.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground p-10 text-center text-sm">Waiting for responses</CardContent>
        </Card>
      ) : tab === "summary" ? (
        <div className="space-y-4">
          <SelectionSummary responses={responses} canMark={canMarkOutcome} onSave={saveOutcome} savingId={savingId} />
          {questions.map((q) => (
            <QuestionSummary key={q.id} question={q} responses={responses} />
          ))}
        </div>
      ) : tab === "question" ? (
        question ? (
          <div className="space-y-4">
            <Pager index={questionIndex} count={questions.length} onChange={setQuestionIndex}>
              <Select value={question.id} onValueChange={(v) => v && setQuestionIndex(questions.findIndex((q) => q.id === v))}>
                <SelectTrigger className="w-full">
                  <SelectValue>{() => question.question_text}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {questions.map((q) => (
                    <SelectItem key={q.id} value={q.id}>
                      {q.question_text}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Pager>
            <QuestionBreakdown question={question} responses={responses} formMarked={stats.marked} />
          </div>
        ) : null
      ) : response ? (
        <div className="space-y-4">
          <Pager index={responseIndex} count={responses.length} onChange={setResponseIndex}>
            <Select value={response.id} onValueChange={(v) => v && setResponseIndex(responses.findIndex((r) => r.id === v))}>
              <SelectTrigger className="w-full">
                <SelectValue>{() => `${response.name}${response.attempt > 1 ? ` (attempt ${response.attempt})` : ""}`}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {responses.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.name}
                    {r.attempt > 1 ? ` (attempt ${r.attempt})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Pager>
          <Card className="border-t-primary border-t-8">
            <CardContent className="space-y-1 p-6">
              <p className="text-xl font-medium">{response.name}</p>
              <p className="text-muted-foreground text-sm">
                {response.role} · Attempt {response.attempt} · Submitted {formatIST(response.submittedAt)}
                {response.updatedAt !== response.submittedAt && ` · Edited ${formatIST(response.updatedAt)}`}
              </p>
              <OutcomeEditor
                key={response.id}
                response={response}
                canMark={canMarkOutcome}
                onSave={saveOutcome}
                saving={savingId === response.id}
              />
            </CardContent>
          </Card>
          {sections.map((s) => {
            const sectionQuestions = questionsBySection.get(s.id) ?? [];
            if (sectionQuestions.length === 0) return null;
            return (
              <div key={s.id} className="space-y-3">
                {sections.length > 1 && (
                  <div className="bg-primary text-primary-foreground rounded-md px-4 py-2 text-sm font-medium">{s.title}</div>
                )}
                {sectionQuestions.map((q) => (
                  <Card key={q.id}>
                    <CardContent className="p-6">
                      <QuestionRenderer question={q} value={response.answers[q.id]} applicationId={applicationId} userId={userId} readOnly />
                    </CardContent>
                  </Card>
                ))}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
