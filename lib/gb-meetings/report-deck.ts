import type { GbmMeetingData } from "@/lib/gb-meetings/data";
import type { GbmReport } from "@/lib/gb-meetings/report";
import type { GbmAiSummary } from "@/lib/gb-meetings/ai-summary";
import { npsLabel, questionHeadline } from "@/lib/gb-meetings/report-doc";
import { fmtNumber, fmtPct, type ReportBlock } from "@/lib/report-doc/types";
import { pushBlockSlides, type Deck, type DeckSlide } from "@/lib/report-ppt/deck";

// The GB Meeting report as a presentation: the overall picture one point
// per slide (summary, AI summary, attendance, each question with its chart,
// what members said, follow-ups), then each team on its own.

const short = (text: string, max = 70) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

function delta(now: number | null, before: number | null | undefined, suffix = "") {
  if (now === null || before === null || before === undefined) return "";
  const diff = Math.round((now - before) * 10) / 10;
  return diff === 0 ? " · no change vs last GBM" : ` · ${diff > 0 ? "+" : ""}${diff}${suffix} vs last GBM`;
}

export function buildGbmDeck({
  data,
  report,
  anonymous,
  aiSummary,
  formattedDate,
}: {
  data: GbmMeetingData;
  report: GbmReport;
  anonymous: boolean;
  aiSummary: GbmAiSummary | null;
  formattedDate: string;
}): Deck {
  const slides: DeckSlide[] = [];
  const who = (name: string, team: string) => (anonymous ? team : `${name} · ${team}`);
  const overall =
    report.questions.find((q) => q.type === "rating_1_10" && /overall/i.test(q.section)) ??
    report.questions.find((q) => q.type === "rating_1_10");
  const npsQuestions = report.questions.filter((q) => q.type === "rating_0_10").slice(0, 2);

  // ---- Summary ----
  pushBlockSlides(
    slides,
    { category: "Summary", heading: "How the GBM went" },
    {
      type: "stats",
      items: [
        { label: "Attendance", value: `${report.present}/${report.invited}`, sub: `${report.attendancePercent}% of the department's JMs` },
        {
          label: "Overall experience",
          value: overall?.average != null ? `${overall.average}/10` : "—",
          sub: delta(overall?.average ?? null, overall?.previous?.average).replace(/^ · /, "") || undefined,
        },
        ...npsQuestions.map((q, i) => ({
          label: npsLabel(q.text, i),
          value: q.nps === null ? "—" : String(q.nps),
          sub: `% promoters − % detractors${delta(q.nps, q.previous?.nps)}`,
        })),
      ],
    },
  );
  if (data.meeting.notes) pushBlockSlides(slides, { category: "Summary", heading: "Notes" }, { type: "text", text: data.meeting.notes });

  // ---- AI summary ----
  if (aiSummary) {
    const category = "AI Summary";
    pushBlockSlides(slides, { category, heading: "Overall" }, { type: "text", text: aiSummary.overall.summary });
    const lists: [string, string[]][] = [
      ["Themes", aiSummary.overall.themes],
      ["Concerns", aiSummary.overall.concerns],
      ["Suggested actions", aiSummary.overall.suggested_actions],
    ];
    for (const [heading, items] of lists) {
      if (items.length) pushBlockSlides(slides, { category, heading }, { type: "list", items: items.map((text) => ({ text })) });
    }
    if (aiSummary.sections.length) {
      pushBlockSlides(slides, { category, heading: "By section" }, { type: "list", items: aiSummary.sections.map((s) => ({ label: s.section, text: s.summary })) });
    }
  }

  // ---- Attendance ----
  if (anonymous) {
    pushBlockSlides(
      slides,
      { category: "Attendance", heading: "Present by team" },
      { type: "table", columns: ["Team", "Present", "Invited"], numeric: [1, 2], rows: report.teams.map((t) => [t.team, fmtNumber(t.present), fmtNumber(t.invited)]) },
    );
  } else {
    pushBlockSlides(
      slides,
      { category: "Attendance", heading: `Present (${report.present})` },
      { type: "table", columns: ["Member", "Team"], rows: report.presentNames.map((p) => [p.name, p.team]), empty: "No one was marked present." },
    );
    if (report.absent.length > 0) {
      pushBlockSlides(
        slides,
        { category: "Attendance", heading: `Absent (${report.absent.length})` },
        { type: "table", columns: ["Member", "Team", "Reason"], rows: report.absent.map((a) => [a.name, a.team, a.reason ?? "—"]) },
      );
    }
  }

  // ---- Each question: one slide with its chart and every remark ----
  for (const section of report.sections) {
    for (const q of section.questions) {
      const change =
        q.type === "yes_no" ? delta(q.yesPercent, q.previous?.yesPercent, "%") : q.type !== "text" ? delta(q.average, q.previous?.average) : "";
      const caption = `${questionHeadline(q)}${change}`;

      let block: ReportBlock | undefined;
      if ((q.type === "rating_1_10" || q.type === "rating_0_10") && q.answered > 0) {
        const start = q.type === "rating_1_10" ? 1 : 0;
        block = {
          type: "columns",
          series: ["Answers"],
          categories: q.distribution.slice(start).map((_, i) => String(i + start)),
          values: [q.distribution.slice(start)],
        };
      } else if (q.type === "yes_no" && q.yesCount + q.noCount > 0) {
        block = {
          type: "bars",
          series: ["Answers"],
          rows: [
            { label: "Yes", values: [q.yesCount] },
            { label: "No", values: [q.noCount] },
          ],
          valueLabels: [
            `${q.yesCount} · ${fmtPct(q.yesPercent)}`,
            `${q.noCount} · ${fmtPct(q.yesPercent === null ? null : 100 - q.yesPercent)}`,
          ],
        };
      } else if (q.type !== "text") {
        block = { type: "text", text: "No answers recorded.", muted: true };
      }

      // Text answers, or remarks on rated questions — all on this slide.
      const entries = q.entries.filter((e) => (q.type === "text" ? e.text?.trim() : e.remarks?.trim()));
      const items = entries.map((e) => {
        const answer =
          q.type === "yes_no" && e.yesNo !== null
            ? ` · ${e.yesNo ? "Yes" : "No"}`
            : q.type !== "text" && q.type !== "yes_no" && e.rating !== null
              ? ` · ${e.rating}/10`
              : "";
        const text = q.type === "text" ? `${e.text}${e.remarks ? ` (Remark: ${e.remarks})` : ""}` : (e.remarks ?? "");
        return { label: `${who(e.name, e.team)}${answer}`, text };
      });

      if (q.type === "text" && items.length === 0) {
        block = { type: "text", text: "No answers recorded.", muted: true };
      }
      slides.push({
        kind: "content",
        category: section.section,
        heading: q.text,
        caption,
        block,
        notes: items.length > 0 ? { title: block ? `What members said (${items.length})` : undefined, items } : undefined,
      });
    }
  }

  // ---- Follow-ups ----
  pushBlockSlides(
    slides,
    { category: "Follow-ups", heading: "Needs follow-up", caption: 'Ratings of 4 or below, NPS/LPS of 6 or below, and "No" where No is a concern.' },
    {
      type: "table",
      columns: [anonymous ? "Team" : "Member", "Question", "Answer", "Remarks"],
      rows: report.followUps.map((f) => [who(f.name, f.team), short(f.question, 90), f.answer, f.remarks ?? "—"]),
      empty: "Nothing flagged.",
    },
  );

  // ---- Team wise ----
  if (report.teams.length > 0) {
    slides.push({
      kind: "divider",
      title: "Team Wise",
      subtitle: data.departmentName,
      detail: `${report.teams.length} team${report.teams.length === 1 ? "" : "s"} · ${formattedDate}`,
    });
    const ratingQs = report.questions.filter((q) => q.type === "rating_1_10" || q.type === "rating_0_10");
    const yesNoQs = report.questions.filter((q) => q.type === "yes_no");
    for (const team of report.teams) {
      const category = team.team;
      const followUps = report.followUps.filter((f) => f.team === team.team);
      const teamOverall = overall ? team.values[overall.id] : null;
      pushBlockSlides(slides, { category, heading: "At a glance" }, {
        type: "stats",
        items: [
          { label: "Attendance", value: `${team.present}/${team.invited}` },
          { label: "Overall experience", value: teamOverall != null ? `${teamOverall}/10` : "—" },
          { label: "Follow-ups", value: fmtNumber(followUps.length), sub: "Answers that need attention" },
        ],
      });
      const ratingRows = ratingQs.filter((q) => team.values[q.id] != null);
      if (ratingRows.length) {
        pushBlockSlides(slides, { category, heading: "Ratings (average out of 10)" }, {
          type: "bars",
          series: ["Average"],
          max: 10,
          rows: ratingRows.map((q) => ({ label: short(q.text), values: [team.values[q.id] ?? null] })),
          valueLabels: ratingRows.map((q) => `${team.values[q.id]}/10`),
        });
      }
      const yesNoRows = yesNoQs.filter((q) => team.values[q.id] != null);
      if (yesNoRows.length) {
        pushBlockSlides(slides, { category, heading: "Yes / No answers (% Yes)" }, {
          type: "bars",
          series: ["% Yes"],
          max: 100,
          suffix: "%",
          rows: yesNoRows.map((q) => ({ label: short(q.text), values: [team.values[q.id] ?? null] })),
        });
      }
      if (followUps.length) {
        pushBlockSlides(slides, { category, heading: "Needs follow-up" }, {
          type: "table",
          columns: ["Member", "Question", "Answer", "Remarks"],
          rows: followUps.map((f) => [anonymous ? "A member" : f.name, short(f.question, 90), f.answer, f.remarks ?? "—"]),
        });
      }
      const teamSummary = aiSummary?.teams.find((t) => t.team === team.team);
      if (teamSummary) pushBlockSlides(slides, { category, heading: "AI summary" }, { type: "text", text: teamSummary.summary });
    }
  }

  return {
    fileTitle: `GBM ${data.departmentName} ${data.meeting.held_on}${anonymous ? " (anonymous)" : ""}`,
    cover: {
      title: "GB Meeting",
      subtitle: data.departmentName,
      detail: `${data.meeting.title ? `${data.meeting.title} · ` : ""}${formattedDate}${anonymous ? " · Anonymous" : ""}`,
    },
    slides,
  };
}
