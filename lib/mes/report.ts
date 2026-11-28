import type { ReportBlock, ReportDoc } from "@/lib/report-doc/types";
import { MES_QUESTIONS, MES_ROLES, type MesDirectory, type MesRow } from "./model";

const MIN_GROUP = 5;
const recommendation = new Set(["AO", "AP"]);

export function mesReport(rows: MesRow[], directory: MesDirectory, scope: string, named: boolean, detail = true): ReportDoc {
  const [kind, id] = scope.split(":");
  const department = directory.departments.find((item) => item.id === id);
  const team = directory.teams.find((item) => item.id === id);
  const subtitle = kind === "department" ? department?.label ?? "Department"
    : kind === "team" ? team?.label ?? "Team" : "Entire local committee";
  const selected = rows.filter((row) => kind === "department" ? row.department === id : kind === "team" ? row.team === id : true);
  const doc: ReportDoc = { title: "MES Report", subtitle, meta: named ? "Confidential · named responses" : "Aggregate survey results", blocks: [] };
  if (!named && selected.length < MIN_GROUP) {
    doc.blocks.push({ type: "text", text: "Aggregate results are available for groups with at least five responses." });
    return doc;
  }
  const blocks: ReportBlock[] = doc.blocks;
  blocks.push({ type: "stats", items: [
    { label: "Responses", value: String(selected.length) },
    { label: "Department mapped", value: String(selected.filter((row) => row.department).length) },
    { label: "Team mapped", value: String(selected.filter((row) => row.team).length) },
    { label: "Role mapped", value: String(selected.filter((row) => row.role).length) },
  ] });
  blocks.push({ type: "text", text: named
    ? "Names and written responses are confidential. Diversity-consent and sensitive demographic questions are excluded."
    : "Counts use the answers received for each question. Written comments and sensitive demographic questions are excluded. Charts with fewer than five answers are withheld." });
  const scores: { title: string; average: number; count: number }[] = [];
  const charts: ReportBlock[] = [];
  for (const question of MES_QUESTIONS) {
    if (question.confidential || question.key !== question.target) continue;
    const values = selected.flatMap((row) => row.answers[question.key] ? [row.answers[question.key]] : []);
    if (values.length < (named ? 1 : MIN_GROUP)) continue;
    if (question.kind === "score") {
      const numeric = values.map(Number);
      const average = numeric.reduce((sum, value) => sum + value, 0) / values.length;
      const nps = Math.round(100 * (numeric.filter((n) => n >= 9).length - numeric.filter((n) => n <= 6).length) / numeric.length);
      scores.push({ title: question.label, average, count: values.length });
      charts.push({ type: "bars", title: question.label, series: ["Responses"], rows: [...new Set(numeric)].sort((a, b) => a - b)
        .map((n) => ({ label: String(n), values: [numeric.filter((v) => v === n).length] })) });
      charts.push({ type: "text", text: `${values.length} answers · Average ${average.toFixed(1)}/10${recommendation.has(question.key) ? ` · Net recommendation score ${nps} (9–10 minus 0–6, as percentages)` : ""}` });
    }
    if (question.kind === "choice") {
      charts.push({ type: "bars", title: question.label, series: ["Responses"], rows: question.choices
        .map((label) => ({ label, values: [values.filter((v) => v === label).length] })).filter((row) => row.values[0] > 0) });
    }
  }
  if (scores.length) {
    const ordered = scores.sort((a, b) => b.average - a.average);
    blocks.push({ type: "heading", text: "Engagement highlights" });
    for (const [label, items] of [["Highest average scores", ordered.slice(0, 3)], ["Lowest average scores", [...ordered].reverse().slice(0, Math.min(3, Math.max(0, ordered.length - 3)))]] as const) {
      if (items.length) blocks.push({ type: "bars", title: label, series: ["Average out of 10"], max: 10,
        rows: items.map((item) => ({ label: item.title, values: [item.average] })),
        valueLabels: items.map((item) => `${item.average.toFixed(1)}/10 · ${item.count} answers`) });
    }
  }
  const breakdowns = [
    { title: "Responses by department", options: directory.departments, field: "department" },
    { title: "Responses by role", options: Object.entries(MES_ROLES).map(([id, label]) => ({ id, label })), field: "role" },
  ] as const;
  for (const group of breakdowns) {
    const counts = group.options.map(({ id: key, label }) => ({ label, values: [selected.filter((row) => row[group.field] === key).length] }));
    const available = counts.filter((row) => row.values[0] >= (named ? 1 : MIN_GROUP));
    if (available.length) blocks.push({ type: "bars", title: group.title, series: ["Responses"], rows: available });
  }
  if (charts.length) blocks.push({ type: "heading", text: "Question results" }, ...charts);
  if (named && selected.length) {
    const departmentNames = new Map(directory.departments.map((item) => [item.id, item.label]));
    const teamNames = new Map(directory.teams.map((item) => [item.id, item.label]));
    if (!detail) {
      blocks.push({ type: "heading", text: "Confidential respondent list" }, {
        type: "table", columns: ["Respondent", "Department", "Team", "Role"],
        rows: selected.map((row) => [
          row.name || "Name unavailable",
          departmentNames.get(row.department) ?? "Unmapped",
          teamNames.get(row.team) ?? "Unmapped",
          MES_ROLES[row.role as keyof typeof MES_ROLES] ?? "Unmapped",
        ]),
      });
      return doc;
    }
    blocks.push({ type: "heading", text: "Confidential response detail" });
    for (const row of selected) {
      blocks.push({ type: "subheading", text: row.name || "Name unavailable" });
      const answered = MES_QUESTIONS.filter((q) => !q.confidential && q.key === q.target && row.answers[q.key] && !["H", "I"].includes(q.key));
      const labels = [
        departmentNames.get(row.department),
        teamNames.get(row.team),
        MES_ROLES[row.role as keyof typeof MES_ROLES],
      ].filter(Boolean);
      if (labels.length) blocks.push({ type: "text", text: labels.join(" · ") });
      blocks.push({ type: "list", items: answered.map((q) => ({ label: q.label, text: row.answers[q.key] })) });
    }
  }
  return doc;
}
