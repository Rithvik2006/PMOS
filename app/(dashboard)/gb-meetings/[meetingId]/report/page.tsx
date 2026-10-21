import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { isGbAiSummaryEnabled, loadGbMeeting, loadPreviousGbMeeting } from "@/lib/gb-meetings/data";
import { buildGbmReport, type QuestionStats } from "@/lib/gb-meetings/report";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { MeetingHeader } from "../meeting-header";
import { ReportToolbar } from "./report-toolbar";
import { AiSummaryPanel } from "./ai-summary-panel";
import { gbmAiSummarySchema, hasSomethingToSummarise } from "@/lib/gb-meetings/ai-summary";

// Generating the AI summary (a server action on this page) can take up to a minute.
export const maxDuration = 120;
import { formatGbmDate } from "../../format";

function Delta({ now, before, suffix = "" }: { now: number | null; before: number | null | undefined; suffix?: string }) {
  if (now === null || before === null || before === undefined) return null;
  const diff = Math.round((now - before) * 10) / 10;
  if (diff === 0) return <span className="text-muted-foreground text-xs">(no change)</span>;
  return (
    <span className={cn("text-xs", diff > 0 ? "text-emerald-600" : "text-red-600")}>
      ({diff > 0 ? "+" : ""}
      {diff}
      {suffix} vs last GBM)
    </span>
  );
}

function Distribution({ q }: { q: QuestionStats }) {
  const start = q.type === "rating_1_10" ? 1 : 0;
  const values = q.distribution.slice(start);
  const peak = Math.max(1, ...values);
  return (
    <div className="flex items-end gap-1" aria-label="Rating distribution">
      {values.map((count, i) => (
        <div key={i} className="flex w-6 flex-col items-center gap-0.5">
          <span className="text-muted-foreground text-[10px] tabular-nums">{count || ""}</span>
          <div className="bg-primary/80 w-full rounded-sm" style={{ height: `${(count / peak) * 40 + (count ? 2 : 0)}px` }} />
          <span className="text-muted-foreground text-[10px] tabular-nums">{i + start}</span>
        </div>
      ))}
    </div>
  );
}

function npsLabel(text: string, index: number) {
  if (/leadership/i.test(text)) return "LPS (leadership)";
  if (/friend/i.test(text)) return "NPS (friend)";
  return `NPS-style score ${index + 1}`;
}

function headline(q: QuestionStats) {
  if (q.type === "yes_no") return q.yesPercent === null ? "No answers" : `${q.yesPercent}% Yes (${q.yesCount} yes · ${q.noCount} no)`;
  if (q.type === "text") return `${q.answered} answer(s)`;
  if (q.average === null) return "No answers";
  return `Average ${q.average}/10 · lowest ${q.min} · highest ${q.max}`;
}

export default async function GbMeetingReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ meetingId: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isOrgManager(user)) redirect("/dashboard");

  const { meetingId } = await params;
  const { view } = await searchParams;
  const anonymous = view === "anonymous";

  const data = await loadGbMeeting(meetingId);
  if (!data) notFound();
  const [previous, aiSummaryEnabled] = await Promise.all([loadPreviousGbMeeting(data.meeting), isGbAiSummaryEnabled()]);
  const report = buildGbmReport(data, previous);

  const ratingQuestions = report.questions.filter((q) => q.type !== "text");
  // Questions are editable, so match loosely and fall back to the first rating.
  const overall =
    report.questions.find((q) => q.type === "rating_1_10" && /overall/i.test(q.section)) ??
    report.questions.find((q) => q.type === "rating_1_10");
  const npsQuestions = report.questions.filter((q) => q.type === "rating_0_10");
  const who = (name: string, team: string) => (anonymous ? team : `${name} · ${team}`);

  // Flat answer export (names left out of the anonymous version).
  const csvRows = report.questions.flatMap((q) =>
    q.entries.map((e) => ({
      team: e.team,
      name: anonymous ? "" : e.name,
      section: q.section,
      question: q.text,
      answer:
        q.type === "yes_no" ? (e.yesNo === null ? "" : e.yesNo ? "Yes" : "No") : q.type === "text" ? (e.text ?? "") : String(e.rating ?? ""),
      remarks: e.remarks ?? "",
    })),
  );

  const storedSummary = gbmAiSummarySchema.safeParse(data.meeting.ai_summary);
  const latestAnswerAt = data.responses.reduce((max, r) => (r.updated_at > max ? r.updated_at : max), "");
  const summaryStale =
    !!data.meeting.ai_summary_generated_at && latestAnswerAt > data.meeting.ai_summary_generated_at;

  const absentByTeam = new Map<string, number>();
  for (const a of report.absent) absentByTeam.set(a.team, (absentByTeam.get(a.team) ?? 0) + 1);

  return (
    <div className="max-w-5xl space-y-6">
      <MeetingHeader data={data} step="report" />

      {data.meeting.status !== "finalized" && (
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm print:hidden">
          This is a preview. Click &quot;Give report&quot; once all answers are in to lock the meeting.
        </p>
      )}

      <ReportToolbar
        meetingId={meetingId}
        anonymous={anonymous}
        filename={`GBM ${data.departmentName} ${data.meeting.held_on}${anonymous ? " (anonymous)" : ""}.csv`}
        rows={csvRows}
      />

      {/* Print title (the on-screen header is hidden when printing) */}
      <div className="hidden print:block">
        <h1 className="text-xl font-semibold">
          {data.meeting.title || "GB Meeting"} — {data.departmentName}
        </h1>
        <p className="text-sm">
          {formatGbmDate(data.meeting.held_on)} · {anonymous ? "Anonymous report" : "Report with names"}
        </p>
      </div>

      {/* 1. Summary */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="space-y-1 p-4">
            <p className="text-muted-foreground text-xs uppercase tracking-wide">Attendance</p>
            <p className="text-2xl font-semibold tabular-nums">
              {report.present}/{report.invited}
            </p>
            <p className="text-muted-foreground text-xs">{report.attendancePercent}% of the department&apos;s JMs</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-1 p-4">
            <p className="text-muted-foreground text-xs uppercase tracking-wide">Overall experience</p>
            <p className="text-2xl font-semibold tabular-nums">{overall?.average ?? "—"}<span className="text-base">/10</span></p>
            <Delta now={overall?.average ?? null} before={overall?.previous?.average} />
          </CardContent>
        </Card>
        {npsQuestions.slice(0, 2).map((q, i) => (
          <Card key={q.id}>
            <CardContent className="space-y-1 p-4">
              <p className="text-muted-foreground text-xs uppercase tracking-wide">{npsLabel(q.text, i)}</p>
              <p className="text-2xl font-semibold tabular-nums">{q.nps ?? "—"}</p>
              <p className="text-muted-foreground text-xs">
                % promoters (9–10) − % detractors (0–6) <Delta now={q.nps} before={q.previous?.nps} />
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {aiSummaryEnabled && (
        <AiSummaryPanel
          meetingId={meetingId}
          summary={storedSummary.success ? storedSummary.data : null}
          generatedAt={data.meeting.ai_summary_generated_at}
          stale={summaryStale}
          hasInput={hasSomethingToSummarise(report)}
        />
      )}

      {data.meeting.notes && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Notes</CardTitle>
          </CardHeader>
          <CardContent className="text-sm whitespace-pre-wrap">{data.meeting.notes}</CardContent>
        </Card>
      )}

      {/* Attendance detail */}
      <Card className="break-inside-avoid">
        <CardHeader>
          <CardTitle className="text-base">Attendance</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {anonymous ? (
            <ul className="space-y-1">
              {report.teams.map((t) => (
                <li key={t.team}>
                  <span className="font-medium">{t.team}</span>: {t.present}/{t.invited} present
                </li>
              ))}
            </ul>
          ) : (
            <>
              <p>
                <span className="font-medium">Present:</span>{" "}
                {report.presentNames.map((p) => `${p.name} (${p.team})`).join(", ") || "—"}
              </p>
              <p>
                <span className="font-medium">Absent:</span>{" "}
                {report.absent.length === 0
                  ? "None"
                  : report.absent.map((a) => `${a.name} (${a.team})${a.reason ? ` — ${a.reason}` : ""}`).join("; ")}
              </p>
            </>
          )}
        </CardContent>
      </Card>

      {/* 2. Section by section */}
      {report.sections.map((s) => (
        <div key={s.section} className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">{s.section}</h2>
          {s.questions.map((q) => {
            const withNotes = q.entries.filter((e) => (q.type === "text" ? e.text?.trim() : e.remarks?.trim()));
            return (
              <Card key={q.id} className="break-inside-avoid">
                <CardHeader className="space-y-1">
                  <CardTitle className="text-sm leading-snug">{q.text}</CardTitle>
                  <p className="text-sm">
                    <span className="font-medium">{headline(q)}</span>{" "}
                    {q.type === "yes_no" ? (
                      <Delta now={q.yesPercent} before={q.previous?.yesPercent} suffix="%" />
                    ) : q.type !== "text" ? (
                      <Delta now={q.average} before={q.previous?.average} />
                    ) : null}
                  </p>
                </CardHeader>
                <CardContent className="space-y-3">
                  {(q.type === "rating_1_10" || q.type === "rating_0_10") && q.answered > 0 && <Distribution q={q} />}
                  {withNotes.length > 0 && (
                    <ul className="space-y-1.5 text-sm">
                      {withNotes.map((e) => (
                        <li key={e.attendeeId} className="border-l-2 pl-3">
                          <span className="text-muted-foreground text-xs">
                            {who(e.name, e.team)}
                            {q.type === "yes_no" && e.yesNo !== null ? ` · ${e.yesNo ? "Yes" : "No"}` : ""}
                            {q.type !== "text" && q.type !== "yes_no" && e.rating !== null ? ` · ${e.rating}/10` : ""}
                          </span>
                          <p>{q.type === "text" ? e.text : e.remarks}</p>
                          {q.type === "text" && e.remarks && <p className="text-muted-foreground text-xs">Remark: {e.remarks}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      ))}

      {/* 3. Team breakdown */}
      {report.teams.length > 0 && ratingQuestions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Team breakdown</CardTitle>
            <p className="text-muted-foreground text-xs">Average rating, or % Yes for Yes/No questions, per team.</p>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-72">Question</TableHead>
                  {report.teams.map((t) => (
                    <TableHead key={t.team} className="text-center whitespace-nowrap">
                      {t.team}
                      <div className="text-muted-foreground text-[10px] font-normal">
                        {t.present}/{t.invited} present
                      </div>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {ratingQuestions.map((q) => (
                  <TableRow key={q.id}>
                    <TableCell className="text-xs">{q.text}</TableCell>
                    {report.teams.map((t) => {
                      const v = t.values[q.id];
                      return (
                        <TableCell key={t.team} className="text-center tabular-nums">
                          {v === null || v === undefined ? "—" : q.type === "yes_no" ? `${v}%` : v}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* 4. Follow-ups */}
      <Card className="break-inside-avoid">
        <CardHeader>
          <CardTitle className="text-base">Needs follow-up</CardTitle>
          <p className="text-muted-foreground text-xs">
            Ratings of 4 or below, NPS/LPS of 6 or below, and &quot;No&quot; on questions where No is a concern.
          </p>
        </CardHeader>
        <CardContent className="p-0">
          {report.followUps.length === 0 ? (
            <p className="text-muted-foreground p-6 pt-0 text-sm">Nothing flagged.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{anonymous ? "Team" : "Member"}</TableHead>
                  <TableHead>Question</TableHead>
                  <TableHead>Answer</TableHead>
                  <TableHead>Remarks</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.followUps.map((f, i) => (
                  <TableRow key={i}>
                    <TableCell className="whitespace-nowrap">{who(f.name, f.team)}</TableCell>
                    <TableCell className="text-xs">{f.question}</TableCell>
                    <TableCell className="font-medium">{f.answer}</TableCell>
                    <TableCell className="text-xs">{f.remarks ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {!report.hasPrevious && (
        <p className="text-muted-foreground text-xs">
          No earlier finalized GBM for this department, so there&apos;s no comparison yet.
        </p>
      )}
    </div>
  );
}
