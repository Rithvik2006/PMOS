import type { TeamReportData } from "@/lib/team-report";
import type { ReportPeriod } from "@/lib/report-period";
import type { ReportDoc } from "@/lib/report-doc/types";
import { fmtNumber, fmtPct, pct } from "@/lib/report-doc/types";
import { docToSlides, pushBlockSlides, type Deck, type DeckSlide } from "@/lib/report-ppt/deck";
import { TEAM_REPORT_BREAKDOWN_HEADING } from "@/lib/team-report-doc";

// The Team Report as a presentation: the team's overall picture one topic
// per slide (from the same ReportDoc as the page/PDF), then Junior Manager
// by Junior Manager.
export function buildTeamDeck(data: TeamReportData, period: ReportPeriod, doc: ReportDoc): Deck {
  const slides: DeckSlide[] = docToSlides(doc).filter(
    // The page's last section repeats every Junior Manager in one table;
    // the section below covers it one person per slide instead.
    (s) => !(s.kind === "content" && s.category === TEAM_REPORT_BREAKDOWN_HEADING),
  );

  if (data.members.length > 0) {
    slides.push({
      kind: "divider",
      title: "Junior Manager Wise",
      subtitle: data.team.label,
      detail: `${data.members.length} Junior Manager${data.members.length === 1 ? "" : "s"} · ${period.label}`,
    });
    for (const member of data.members) {
      const category = member.name;
      pushBlockSlides(
        slides,
        { category, heading: member.isActive ? `Team Leader: ${data.team.leader}` : "No longer on the team" },
        {
          type: "stats",
          items: [
            {
              label: "Task completion",
              value: fmtPct(pct(member.tasksDone, member.tasksAssigned)),
              sub: `${member.tasksDone} of ${member.tasksAssigned} tasks`,
            },
            {
              label: "Performance achieved",
              value: fmtPct(pct(member.perfAchieved, member.perfTarget)),
              sub: `${fmtNumber(member.perfAchieved)} of ${fmtNumber(member.perfTarget)} target`,
            },
            {
              label: "Engagement attendance",
              value: fmtPct(pct(member.engagementsAttended, member.engagementsMarked)),
              sub: `${member.engagementsAttended} of ${member.engagementsMarked} attended`,
            },
            { label: "Reward points", value: fmtNumber(member.rewardPoints) },
          ],
        },
      );
      if (member.parameters.length > 0) {
        const params = [...member.parameters].sort((a, b) => a.name.localeCompare(b.name));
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
    fileTitle: `${data.team.label} - ${period.label}`,
    cover: { title: "Team Report", subtitle: data.team.label, detail: `${data.department.name} · ${period.label}` },
    slides,
  };
}
