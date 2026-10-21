import type { GbmMeetingData } from "@/lib/gb-meetings/data";
import type { GbmReport, QuestionStats } from "@/lib/gb-meetings/report";
import type { GbmAiSummary } from "@/lib/gb-meetings/ai-summary";
import { fmtNumber, fmtPct, type ReportBlock, type ReportDoc } from "@/lib/report-doc/types";

// The GB Meeting report as a ReportDoc, for the downloadable PDF: the same
// content as the report page (summary, AI summary, attendance, every
// question with its chart and remarks, team breakdown, follow-ups).

export function npsLabel(text: string, index: number) {
  if (/leadership/i.test(text)) return "LPS (leadership)";
  if (/friend/i.test(text)) return "NPS (friend)";
  return `NPS-style score ${index + 1}`;
}

export function questionHeadline(q: QuestionStats) {
  if (q.type === "yes_no") return q.yesPercent === null ? "No answers" : `${q.yesPercent}% Yes (${q.yesCount} yes · ${q.noCount} no)`;
  if (q.type === "text") return `${q.answered} answer(s)`;
  if (q.average === null) return "No answers";
  return `Average ${q.average}/10 · lowest ${q.min} · highest ${q.max}`;
}

function delta(now: number | null, before: number | null | undefined, suffix = "") {
  if (now === null || before === null || before === undefined) return "";
  const diff = Math.round((now - before) * 10) / 10;
  return diff === 0 ? " (no change vs last GBM)" : ` (${diff > 0 ? "+" : ""}${diff}${suffix} vs last GBM)`;
}

export function buildGbmReportDoc({
  data,
  report,
  anonymous,
  aiSummary,
  formattedDate,
  generatedAt,
}: {
  data: GbmMeetingData;
  report: GbmReport;
  anonymous: boolean;
  aiSummary: GbmAiSummary | null;
  formattedDate: string;
  generatedAt: Date;
}): ReportDoc {
  const b: ReportBlock[] = [];
  const who = (name: string, team: string) => (anonymous ? team : `${name} · ${team}`);
  const overall =
    report.questions.find((q) => q.type === "rating_1_10" && /overall/i.test(q.section)) ??
    report.questions.find((q) => q.type === "rating_1_10");
  const npsQuestions = report.questions.filter((q) => q.type === "rating_0_10").slice(0, 2);

  // ---- Summary ----
  b.push({ type: "heading", text: "Summary" });
  b.push({
    type: "stats",
    items: [
      { label: "Attendance", value: `${report.present}/${report.invited}`, sub: `${report.attendancePercent}% of the department's JMs` },
      {
        label: "Overall experience",
        value: overall?.average !== null && overall?.average !== undefined ? `${overall.average}/10` : "—",
        sub: delta(overall?.average ?? null, overall?.previous?.average).trim() || undefined,
      },
      ...npsQuestions.map((q, i) => ({
        label: npsLabel(q.text, i),
        value: q.nps === null ? "—" : String(q.nps),
        sub: `% promoters − % detractors${delta(q.nps, q.previous?.nps)}`,
      })),
    ],
  });
  if (data.meeting.notes) {
    b.push({ type: "subheading", text: "Notes" });
    b.push({ type: "text", text: data.meeting.notes });
  }

  // ---- AI summary ----
  if (aiSummary) {
    b.push({ type: "heading", text: "AI summary of remarks" });
    b.push({ type: "text", muted: true, text: "Written by Claude from the remarks and text answers, without member names." });
    b.push({ type: "text", text: aiSummary.overall.summary });
    if (aiSummary.overall.themes.length) b.push({ type: "list", title: "Themes", items: aiSummary.overall.themes.map((t) => ({ text: t })) });
    if (aiSummary.overall.concerns.length) b.push({ type: "list", title: "Concerns", items: aiSummary.overall.concerns.map((t) => ({ text: t })) });
    if (aiSummary.overall.suggested_actions.length)
      b.push({ type: "list", title: "Suggested actions", items: aiSummary.overall.suggested_actions.map((t) => ({ text: t })) });
    if (aiSummary.sections.length)
      b.push({ type: "list", title: "By section", items: aiSummary.sections.map((s) => ({ label: s.section, text: s.summary })) });
    if (aiSummary.teams.length) b.push({ type: "list", title: "By team", items: aiSummary.teams.map((t) => ({ label: t.team, text: t.summary })) });
  }

  // ---- Attendance ----
  b.push({ type: "heading", text: "Attendance" });
  if (anonymous) {
    b.push({
      type: "table",
      columns: ["Team", "Present", "Invited"],
      numeric: [1, 2],
      rows: report.teams.map((t) => [t.team, fmtNumber(t.present), fmtNumber(t.invited)]),
    });
  } else {
    b.push({
      type: "table",
      title: "Present",
      columns: ["Member", "Team"],
      rows: report.presentNames.map((p) => [p.name, p.team]),
      empty: "No one was marked present.",
    });
    b.push({
      type: "table",
      title: "Absent",
      columns: ["Member", "Team", "Reason"],
      rows: report.absent.map((a) => [a.name, a.team, a.reason ?? "—"]),
      empty: "No one was absent.",
    });
  }

  // ---- Questions, section by section ----
  for (const s of report.sections) {
    b.push({ type: "heading", text: s.section });
    for (const q of s.questions) {
      b.push({ type: "subheading", text: q.text });
      const change =
        q.type === "yes_no" ? delta(q.yesPercent, q.previous?.yesPercent, "%") : q.type !== "text" ? delta(q.average, q.previous?.average) : "";
      b.push({ type: "text", text: `${questionHeadline(q)}${change}` });
      if ((q.type === "rating_1_10" || q.type === "rating_0_10") && q.answered > 0) {
        const start = q.type === "rating_1_10" ? 1 : 0;
        b.push({
          type: "columns",
          height: "compact",
          series: ["Answers"],
          categories: q.distribution.slice(start).map((_, i) => String(i + start)),
          values: [q.distribution.slice(start)],
        });
      }
      if (q.type === "yes_no" && q.yesCount + q.noCount > 0) {
        b.push({
          type: "bars",
          series: ["Answers"],
          rows: [
            { label: "Yes", values: [q.yesCount] },
            { label: "No", values: [q.noCount] },
          ],
        });
      }
      const notes = q.entries.filter((e) => (q.type === "text" ? e.text?.trim() : e.remarks?.trim()));
      if (notes.length > 0) {
        b.push({
          type: "list",
          items: notes.map((e) => {
            const answer =
              q.type === "yes_no" && e.yesNo !== null ? ` · ${e.yesNo ? "Yes" : "No"}` : q.type !== "text" && q.type !== "yes_no" && e.rating !== null ? ` · ${e.rating}/10` : "";
            const text = q.type === "text" ? `${e.text}${e.remarks ? ` (Remark: ${e.remarks})` : ""}` : (e.remarks ?? "");
            return { label: `${who(e.name, e.team)}${answer}`, text };
          }),
        });
      }
    }
  }

  // ---- Team breakdown ----
  const scored = report.questions.filter((q) => q.type !== "text");
  if (report.teams.length > 0 && scored.length > 0) {
    b.push({ type: "heading", text: "Team breakdown" });
    b.push({ type: "text", muted: true, text: "Average rating, or % Yes for Yes/No questions, per team." });
    b.push({
      type: "table",
      columns: ["Question", ...report.teams.map((t) => `${t.team} (${t.present}/${t.invited})`)],
      numeric: report.teams.map((_, i) => i + 1),
      rows: scored.map((q) => [
        q.text,
        ...report.teams.map((t) => {
          const v = t.values[q.id];
          return v === null || v === undefined ? "—" : q.type === "yes_no" ? fmtPct(v) : String(v);
        }),
      ]),
    });
  }

  // ---- Follow-ups ----
  b.push({ type: "heading", text: "Needs follow-up" });
  b.push({ type: "text", muted: true, text: 'Ratings of 4 or below, NPS/LPS of 6 or below, and "No" on questions where No is a concern.' });
  b.push({
    type: "table",
    columns: [anonymous ? "Team" : "Member", "Question", "Answer", "Remarks"],
    rows: report.followUps.map((f) => [who(f.name, f.team), f.question, f.answer, f.remarks ?? "—"]),
    empty: "Nothing flagged.",
  });
  if (!report.hasPrevious) {
    b.push({ type: "text", muted: true, text: "No earlier finalized GBM for this department, so there's no comparison yet." });
  }

  return {
    title: `${data.meeting.title || "GB Meeting"} — ${data.departmentName}`,
    subtitle: `${formattedDate} · ${anonymous ? "Anonymous report" : "Report with names"}${data.meeting.status === "finalized" ? "" : " · Draft preview"}`,
    meta: `Generated ${generatedAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}`,
    blocks: b,
  };
}
