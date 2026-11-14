import type { TeamReportData } from "@/lib/team-report";
import type { ReportPeriod } from "@/lib/report-period";
import { shortMonthLabel, shortWeekLabel } from "@/lib/report-period";
import { fmtNumber, fmtPct, pct, type ReportBlock, type ReportDoc } from "@/lib/report-doc/types";

// The section that lists every Junior Manager in one table. The deck drops
// it and covers the same ground one Junior Manager per slide.
export const TEAM_REPORT_BREAKDOWN_HEADING = "Junior Manager breakdown";

// The Team Report as a ReportDoc — rendered on the page and as the
// downloadable PDF from the same blocks. Same sections as the Department
// Report, broken down by Junior Manager instead of by team.
export function buildTeamReportDoc(data: TeamReportData, period: ReportPeriod, generatedAt: Date): ReportDoc {
  const b: ReportBlock[] = [];
  const jmPct = pct(data.jmTasks.done, data.jmTasks.assigned);
  const perfTarget = data.performance.reduce((s, p) => s + p.target, 0);
  const perfAchieved = data.performance.reduce((s, p) => s + p.achieved, 0);
  const tvaTarget = data.tva.reduce((s, p) => s + p.target, 0);
  const tvaAchieved = data.tva.reduce((s, p) => s + p.achieved, 0);
  const trendLabels = data.trend.labels.map(period.kind === "quarter" ? shortMonthLabel : shortWeekLabel);
  const showTrend = data.trend.labels.length > 1;
  const attendancePct = pct(data.engagements.attendancePresent, data.engagements.attendanceTotal);

  // ---- Overview ----
  b.push({ type: "heading", text: "Overview" });
  b.push({
    type: "stats",
    items: [
      { label: "Junior Managers", value: fmtNumber(data.hr.jms), sub: `Team Leader: ${data.team.leader}` },
      { label: "JM task completion", value: fmtPct(jmPct), sub: `${data.jmTasks.done} of ${data.jmTasks.assigned} tasks` },
      { label: "Performance achieved", value: fmtPct(pct(perfAchieved, perfTarget)), sub: `${fmtNumber(perfAchieved)} of ${fmtNumber(perfTarget)} target` },
      { label: "Engagements held", value: fmtNumber(data.engagements.total), sub: `${fmtPct(attendancePct)} attendance` },
      { label: "Targets (TVA) achieved", value: fmtPct(pct(tvaAchieved, tvaTarget)), sub: `${fmtNumber(tvaAchieved)} of ${fmtNumber(tvaTarget)}` },
      { label: "SM tasks completed", value: fmtPct(pct(data.smTasks.done, data.smTasks.assigned)), sub: `${data.smTasks.done} of ${data.smTasks.assigned} tasks` },
      { label: "Reward points given", value: fmtNumber(data.rewards.approvedPoints), sub: `${data.rewards.approvedEntries} approved rewards` },
      { label: "Strikes issued", value: fmtNumber(data.strikes), sub: `${data.hr.joined} joined · ${data.hr.left} left` },
    ],
  });

  // ---- Tasks ----
  const withTasks = data.members.filter((m) => m.tasksAssigned > 0);
  b.push({ type: "heading", text: "Tasks" });
  b.push({ type: "subheading", text: "Weekly tasks assigned to Junior Managers" });
  b.push({
    type: "bars",
    title: "Task completion by Junior Manager",
    series: ["Completion %"],
    max: 100,
    suffix: "%",
    rows: withTasks.map((m) => ({ label: m.name, values: [pct(m.tasksDone, m.tasksAssigned)] })),
    valueLabels: withTasks.map((m) => `${m.tasksDone}/${m.tasksAssigned} · ${fmtPct(pct(m.tasksDone, m.tasksAssigned))}`),
  });
  if (showTrend) {
    b.push({
      type: "columns",
      title: `Task completion by ${period.kind === "quarter" ? "month" : "week"}`,
      series: ["Completion %"],
      categories: trendLabels,
      values: [data.trend.taskCompletion],
      max: 100,
      suffix: "%",
    });
  }
  b.push({ type: "subheading", text: "Tasks assigned to the Senior Manager" });
  b.push({
    type: "table",
    columns: ["Task", "Period", "Status"],
    rows: data.smTasks.items.map((t) => [t.text, t.period, t.done ? "Completed" : "Open"]),
    empty: "No tasks were assigned to this team's Senior Manager in this period.",
  });

  // ---- Targets ----
  b.push({ type: "heading", text: "Targets achieved (TVA)" });
  if (data.tva.length > 0) {
    b.push({
      type: "bars",
      series: ["Target", "Achieved"],
      rows: data.tva.map((p) => ({ label: p.name, values: [p.target, p.achieved] })),
      valueLabels: data.tva.map((p) => `${fmtNumber(p.achieved)}/${fmtNumber(p.target)} · ${fmtPct(pct(p.achieved, p.target))}`),
    });
  }
  b.push({
    type: "table",
    columns: ["Target", "Target value", "Achieved", "Achieved %"],
    numeric: [1, 2, 3],
    rows: data.tva.map((p) => [p.name, fmtNumber(p.target), fmtNumber(p.achieved), fmtPct(pct(p.achieved, p.target))]),
    empty: "No targets were set for this team's Senior Manager in this period.",
  });

  // ---- Performance parameters ----
  b.push({ type: "heading", text: "Performance parameters" });
  b.push({
    type: "text",
    muted: true,
    text: "Totals of the weekly targets and achievements the Senior Manager recorded for the team's Junior Managers (e.g. oGV approvals).",
  });
  if (data.performance.length > 0) {
    b.push({
      type: "bars",
      series: ["Target", "Achieved"],
      rows: data.performance.map((p) => ({ label: p.name, values: [p.target, p.achieved] })),
      valueLabels: data.performance.map((p) => `${fmtNumber(p.achieved)}/${fmtNumber(p.target)} · ${fmtPct(pct(p.achieved, p.target))}`),
    });
  }
  b.push({
    type: "table",
    columns: ["Parameter", "Target", "Achieved", "Achieved %", "Entries"],
    numeric: [1, 2, 3, 4],
    rows: data.performance.map((p) => [p.name, fmtNumber(p.target), fmtNumber(p.achieved), fmtPct(pct(p.achieved, p.target)), fmtNumber(p.entries)]),
    empty: "No performance records for this period.",
  });
  if (showTrend) {
    b.push({
      type: "columns",
      title: `Achievement against target by ${period.kind === "quarter" ? "month" : "week"}`,
      series: ["Achieved %"],
      categories: trendLabels,
      values: [data.trend.perfAchievedPct],
      suffix: "%",
    });
  }

  // ---- Engagements ----
  const marked = data.members.filter((m) => m.engagementsMarked > 0);
  b.push({ type: "heading", text: "Engagements" });
  b.push({
    type: "stats",
    items: [
      { label: "Engagements held", value: fmtNumber(data.engagements.total) },
      {
        label: "Attendance",
        value: fmtPct(attendancePct),
        sub: `${data.engagements.attendancePresent} of ${data.engagements.attendanceTotal} marked present`,
      },
      { label: "Kinds of engagement", value: fmtNumber(data.engagements.byType.length) },
    ],
  });
  b.push({
    type: "bars",
    title: "By engagement type",
    series: ["Engagements"],
    rows: data.engagements.byType.map((t) => ({ label: t.type, values: [t.count] })),
  });
  b.push({
    type: "bars",
    title: "Attendance by Junior Manager",
    series: ["Attendance %"],
    max: 100,
    suffix: "%",
    rows: marked.map((m) => ({ label: m.name, values: [pct(m.engagementsAttended, m.engagementsMarked)] })),
    valueLabels: marked.map((m) => `${m.engagementsAttended}/${m.engagementsMarked} · ${fmtPct(pct(m.engagementsAttended, m.engagementsMarked))}`),
  });
  if (showTrend) {
    b.push({
      type: "columns",
      title: `Engagements by ${period.kind === "quarter" ? "month" : "week"}`,
      series: ["Engagements"],
      categories: trendLabels,
      values: [data.trend.engagements],
    });
  }

  // ---- Rewards ----
  b.push({ type: "heading", text: "Rewards" });
  b.push({
    type: "stats",
    items: [
      { label: "Points given", value: fmtNumber(data.rewards.approvedPoints), sub: "Approved rewards, including the Senior Manager's" },
      { label: "Approved rewards", value: fmtNumber(data.rewards.approvedEntries) },
      { label: "Pending review", value: fmtNumber(data.rewards.pending) },
      { label: "Rejected", value: fmtNumber(data.rewards.rejected) },
    ],
  });
  b.push({
    type: "bars",
    title: "Reward points by Junior Manager",
    series: ["Points"],
    rows: data.members.filter((m) => m.rewardPoints > 0).map((m) => ({ label: m.name, values: [m.rewardPoints] })),
  });

  // ---- Internal Roles ----
  const roles = data.internalRoles;
  b.push({ type: "heading", text: "Internal Roles" });
  b.push({
    type: "text",
    muted: true,
    text: "People from this team who applied for internal roles in this period, and what happened after (marked on each form's responses).",
  });
  b.push({
    type: "stats",
    items: [
      { label: "Selection ratio", value: fmtPct(roles.overall.selectionRatio), sub: `${roles.overall.selected} of ${roles.overall.applicants} selected` },
      { label: "Applicants", value: fmtNumber(roles.overall.applicants) },
      { label: "Waitlisted / Not selected", value: `${roles.overall.waitlisted} / ${roles.overall.notSelected}` },
      { label: "Pending", value: fmtNumber(roles.overall.pending), sub: roles.overall.withdrew ? `${roles.overall.withdrew} withdrew` : undefined },
    ],
  });
  b.push({
    type: "table",
    columns: ["Form", "Applicants", "Selected", "Waitlisted", "Not selected", "Pending", "Selection ratio"],
    numeric: [1, 2, 3, 4, 5, 6],
    rows: roles.byForm.map((f) => [
      f.title,
      fmtNumber(f.stats.applicants),
      fmtNumber(f.stats.selected),
      fmtNumber(f.stats.waitlisted),
      fmtNumber(f.stats.notSelected),
      fmtNumber(f.stats.pending),
      fmtPct(f.stats.selectionRatio),
    ]),
    empty: "No one from this team applied for an internal role in this period.",
  });

  // ---- Junior Manager breakdown ----
  b.push({ type: "heading", text: TEAM_REPORT_BREAKDOWN_HEADING });
  b.push({
    type: "table",
    columns: ["Junior Manager", "Tasks done", "Performance achieved", "Engagements attended", "Reward points"],
    numeric: [1, 2, 3, 4],
    rows: data.members.map((m) => [
      m.isActive ? m.name : `${m.name} (left)`,
      m.tasksAssigned ? `${m.tasksDone}/${m.tasksAssigned} (${fmtPct(pct(m.tasksDone, m.tasksAssigned))})` : "—",
      m.perfTarget ? `${fmtNumber(m.perfAchieved)}/${fmtNumber(m.perfTarget)} (${fmtPct(pct(m.perfAchieved, m.perfTarget))})` : "—",
      m.engagementsMarked ? `${m.engagementsAttended}/${m.engagementsMarked} (${fmtPct(pct(m.engagementsAttended, m.engagementsMarked))})` : "—",
      fmtNumber(m.rewardPoints),
    ]),
    empty: "No Junior Managers in this team.",
  });

  return {
    title: `${data.team.label} — Team Report`,
    subtitle: `${data.department.name} · ${period.label}`,
    meta: `Generated ${generatedAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}`,
    blocks: b,
  };
}
