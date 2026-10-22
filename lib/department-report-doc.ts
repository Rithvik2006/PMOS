import type { DepartmentReportData } from "@/lib/department-report";
import type { ReportPeriod } from "@/lib/report-period";
import { shortMonthLabel, shortWeekLabel } from "@/lib/report-period";
import { fmtNumber, fmtPct, pct, type ReportBlock, type ReportDoc } from "@/lib/report-doc/types";

// The Department Report as a ReportDoc — rendered on the page and as the
// downloadable PDF from the same blocks.
export function buildDepartmentReportDoc(data: DepartmentReportData, period: ReportPeriod, generatedAt: Date): ReportDoc {
  const b: ReportBlock[] = [];
  const hrTotal = data.hr.jms + data.hr.sms + data.hr.vps;
  const jmPct = pct(data.jmTasks.done, data.jmTasks.assigned);
  const perfTarget = data.performance.reduce((s, p) => s + p.target, 0);
  const perfAchieved = data.performance.reduce((s, p) => s + p.achieved, 0);
  const tvaTarget = data.tva.reduce((s, p) => s + p.target, 0);
  const tvaAchieved = data.tva.reduce((s, p) => s + p.achieved, 0);
  const trendLabels = data.trend.labels.map(period.kind === "quarter" ? shortMonthLabel : shortWeekLabel);
  const showTrend = data.trend.labels.length > 1;

  // ---- Overview ----
  b.push({ type: "heading", text: "Overview" });
  b.push({
    type: "stats",
    items: [
      { label: "HR size", value: fmtNumber(hrTotal), sub: `${data.hr.jms} JMs · ${data.hr.sms} SMs · ${data.hr.vps} VP${data.hr.vps === 1 ? "" : "s"}` },
      { label: "JM task completion", value: fmtPct(jmPct), sub: `${data.jmTasks.done} of ${data.jmTasks.assigned} tasks` },
      { label: "Performance achieved", value: fmtPct(pct(perfAchieved, perfTarget)), sub: `${fmtNumber(perfAchieved)} of ${fmtNumber(perfTarget)} target` },
      { label: "Engagements held", value: fmtNumber(data.engagements.total), sub: `${fmtPct(pct(data.engagements.attendancePresent, data.engagements.attendanceTotal))} attendance` },
      { label: "Targets (TVA) achieved", value: fmtPct(pct(tvaAchieved, tvaTarget)), sub: `${fmtNumber(tvaAchieved)} of ${fmtNumber(tvaTarget)}` },
      { label: "SM tasks completed", value: fmtPct(pct(data.smTasks.done, data.smTasks.assigned)), sub: `${data.smTasks.done} of ${data.smTasks.assigned} tasks` },
      { label: "Reward points given", value: fmtNumber(data.rewards.approvedPoints), sub: `${data.rewards.approvedEntries} approved rewards` },
      { label: "Strikes issued", value: fmtNumber(data.strikes), sub: data.gbms.count ? `${data.gbms.count} GB meeting(s) held` : "No GB meetings" },
    ],
  });

  // ---- HR ----
  b.push({ type: "heading", text: "HR size" });
  b.push({
    type: "stats",
    items: [
      { label: "Junior Managers", value: fmtNumber(data.hr.jms), sub: "Active now" },
      { label: "Senior Managers", value: fmtNumber(data.hr.sms), sub: "Active teams" },
      { label: "Vice Presidents", value: fmtNumber(data.hr.vps), sub: data.hr.vpNames.join(", ") || "—" },
      { label: "JMs joined / left", value: `${data.hr.joined} / ${data.hr.left}`, sub: "During this period" },
    ],
  });
  b.push({
    type: "bars",
    title: "Junior Managers per team",
    series: ["JMs"],
    rows: data.teams.map((t) => ({ label: t.label, values: [t.activeJms] })),
  });

  // ---- Tasks ----
  b.push({ type: "heading", text: "Tasks" });
  b.push({ type: "subheading", text: "Weekly tasks assigned to Junior Managers" });
  b.push({
    type: "bars",
    title: "Task completion by team",
    series: ["Completion %"],
    max: 100,
    suffix: "%",
    rows: data.teams.filter((t) => t.tasksAssigned > 0).map((t) => ({ label: t.label, values: [pct(t.tasksDone, t.tasksAssigned)] })),
    valueLabels: data.teams
      .filter((t) => t.tasksAssigned > 0)
      .map((t) => `${t.tasksDone}/${t.tasksAssigned} · ${fmtPct(pct(t.tasksDone, t.tasksAssigned))}`),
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
  b.push({ type: "subheading", text: "Tasks assigned to Senior Managers" });
  b.push({
    type: "table",
    columns: ["Senior Manager", "Task", "Period", "Status"],
    rows: data.smTasks.items.map((t) => [t.sm, t.text, t.period, t.done ? "Completed" : "Open"]),
    empty: "No tasks were assigned to this department's Senior Managers in this period.",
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
    empty: "No targets were set for this department's Senior Managers in this period.",
  });

  // ---- Performance parameters ----
  b.push({ type: "heading", text: "Performance parameters" });
  b.push({
    type: "text",
    muted: true,
    text: "Totals of the weekly targets and achievements Senior Managers recorded for their Junior Managers (e.g. oGV approvals).",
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
  b.push({ type: "heading", text: "Engagements" });
  b.push({
    type: "stats",
    items: [
      { label: "Engagements held", value: fmtNumber(data.engagements.total) },
      {
        label: "Attendance",
        value: fmtPct(pct(data.engagements.attendancePresent, data.engagements.attendanceTotal)),
        sub: `${data.engagements.attendancePresent} of ${data.engagements.attendanceTotal} marked present`,
      },
      { label: "Teams that held one", value: fmtNumber(data.teams.filter((t) => t.engagements > 0).length), sub: `of ${data.teams.length} teams` },
      { label: "GB meetings", value: fmtNumber(data.gbms.count), sub: data.gbms.invited ? `${data.gbms.present}/${data.gbms.invited} attended` : undefined },
    ],
  });
  b.push({
    type: "bars",
    title: "By engagement type",
    series: ["Engagements"],
    rows: data.engagements.byType.map((t) => ({ label: t.type, values: [t.count] })),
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
      { label: "Points given", value: fmtNumber(data.rewards.approvedPoints), sub: "Approved rewards" },
      { label: "Approved rewards", value: fmtNumber(data.rewards.approvedEntries) },
      { label: "Pending review", value: fmtNumber(data.rewards.pending) },
      { label: "Rejected", value: fmtNumber(data.rewards.rejected) },
    ],
  });
  b.push({
    type: "bars",
    title: "Reward points by team",
    series: ["Points"],
    rows: data.teams.filter((t) => t.rewardPoints > 0).map((t) => ({ label: t.label, values: [t.rewardPoints] })),
  });

  // ---- Internal Roles ----
  const roles = data.internalRoles;
  b.push({ type: "heading", text: "Internal Roles" });
  b.push({
    type: "text",
    muted: true,
    text: "Junior and Senior Managers from this department who applied for internal roles in this period, and what happened after (marked on each form's responses).",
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
  if (roles.byForm.length > 0) {
    b.push({
      type: "bars",
      title: "Selection ratio by form",
      series: ["Selected %"],
      max: 100,
      suffix: "%",
      rows: roles.byForm.map((f) => ({ label: f.title, values: [f.stats.selectionRatio ?? 0] })),
      valueLabels: roles.byForm.map((f) => `${f.stats.selected}/${f.stats.applicants} · ${fmtPct(f.stats.selectionRatio)}`),
    });
  }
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
    empty: "No one from this department applied for an internal role in this period.",
  });

  // ---- Team breakdown ----
  b.push({ type: "heading", text: "Team breakdown" });
  b.push({
    type: "table",
    columns: ["Team", "Team Leader", "JMs", "Tasks done", "Performance achieved", "Engagements", "Reward points"],
    numeric: [2, 3, 4, 5, 6],
    rows: data.teams.map((t) => [
      t.label,
      t.leader,
      fmtNumber(t.activeJms),
      t.tasksAssigned ? `${t.tasksDone}/${t.tasksAssigned} (${fmtPct(pct(t.tasksDone, t.tasksAssigned))})` : "—",
      t.perfTarget ? `${fmtNumber(t.perfAchieved)}/${fmtNumber(t.perfTarget)} (${fmtPct(pct(t.perfAchieved, t.perfTarget))})` : "—",
      fmtNumber(t.engagements),
      fmtNumber(t.rewardPoints),
    ]),
    empty: "No teams in this department.",
  });

  return {
    title: `${data.department.name} — Department Report`,
    subtitle: period.label,
    meta: `Generated ${generatedAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}`,
    blocks: b,
  };
}
