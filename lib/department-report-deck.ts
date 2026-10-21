import type { DepartmentReportData } from "@/lib/department-report";
import type { ReportPeriod } from "@/lib/report-period";
import type { ReportDoc } from "@/lib/report-doc/types";
import { fmtNumber, fmtPct, pct } from "@/lib/report-doc/types";
import { docToSlides, pushBlockSlides, type Deck, type DeckSlide } from "@/lib/report-ppt/deck";

// The Department Report as a presentation: the overall picture one topic
// per slide (from the same ReportDoc as the page/PDF), then team by team.
export function buildDepartmentDeck(data: DepartmentReportData, period: ReportPeriod, doc: ReportDoc): Deck {
  const slides: DeckSlide[] = docToSlides(doc).filter(
    // The page's last section repeats every team in one table; the
    // team-wise section below covers it one team per slide instead.
    (s) => !(s.kind === "content" && s.category === "Team breakdown"),
  );

  if (data.teams.length > 0) {
    slides.push({
      kind: "divider",
      title: "Team Wise",
      subtitle: data.department.name,
      detail: `${data.teams.length} team${data.teams.length === 1 ? "" : "s"} · ${period.label}`,
    });
    for (const team of data.teams) {
      const category = team.label;
      pushBlockSlides(
        slides,
        { category, heading: `Team Leader: ${team.leader}` },
        {
          type: "stats",
          items: [
            { label: "Junior Managers", value: fmtNumber(team.activeJms) },
            {
              label: "Task completion",
              value: fmtPct(pct(team.tasksDone, team.tasksAssigned)),
              sub: `${team.tasksDone} of ${team.tasksAssigned} tasks`,
            },
            {
              label: "Performance achieved",
              value: fmtPct(pct(team.perfAchieved, team.perfTarget)),
              sub: `${fmtNumber(team.perfAchieved)} of ${fmtNumber(team.perfTarget)} target`,
            },
            { label: "Engagements held", value: fmtNumber(team.engagements) },
            { label: "Reward points", value: fmtNumber(team.rewardPoints) },
          ],
        },
      );
      if (team.parameters.length > 0) {
        const params = [...team.parameters].sort((a, b) => a.name.localeCompare(b.name));
        pushBlockSlides(
          slides,
          { category, heading: "Performance parameters" },
          {
            type: "bars",
            series: ["Target", "Achieved"],
            rows: params.map((p) => ({ label: p.name, values: [p.target, p.achieved] })),
            valueLabels: params.map((p) => `${fmtNumber(p.achieved)}/${fmtNumber(p.target)} · ${fmtPct(pct(p.achieved, p.target))}`),
          },
        );
      }
    }
  }

  return {
    fileTitle: `${data.department.name} - ${period.label}`,
    cover: { title: "Department Report", subtitle: data.department.name, detail: period.label },
    slides,
  };
}
