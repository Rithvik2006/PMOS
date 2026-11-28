import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { leadershipPosition } from "./leadership-position";
import { mesScopeRows } from "./report";
import type { MesDirectory, MesRow } from "./model";

type ChartRow = { label: string; value: number };
type SlideContent = { chart: ChartRow[]; notes: string[]; metric?: string; max?: number; unit?: string };
type Metric = readonly [key: string, label: string];
const minimum = 5;
const hidden = "Results withheld for groups with fewer than five responses.";
const missing = "No reportable answers in this import.";
const roles: Record<string, string> = {
  lcp: "President", vice_president: "Vice-President", senior_manager: "Team Leader",
  pm_manager: "Manager", junior_manager: "Team Member", administrator: "Administrator",
};

const design: Metric[] = [["R", "Job description clarity"], ["S", "Goals and development plans"], ["T", "Purpose and direction"]];
const support: Metric[] = [["U", "Skills and preparation"], ["V", "Applying learning"], ["BG", "PM support"]];
const wellbeing: Metric[] = [["Z", "Internal policies"], ["AD", "Workspace"], ["AE", "Well-being support"], ["AS", "Time satisfaction"]];
const engagement: Metric[] = [["W", "Internal engagement"], ["X", "External engagement"], ["Y", "Connections from engagement"]];
const community: Metric[] = [["AA", "Internal communication"], ["AB", "Recognition awareness"], ["AC", "Access to support"]];
const team: Metric[] = [["AF", "Team building"], ["AH", "Trust and ownership"], ["AI", "Feedback"], ["AL", "Leadership growth"], ["AM", "Hands-on work"], ["AN", "Role improvement"]];
const detailedAreas = [design, support, wellbeing, engagement, community, team];
const combinedAreas = [[...design, ...support], wellbeing, [...engagement, ...community], team];

function distribution(rows: MesRow[], valueOf: (row: MesRow) => string, label: string, answerLabel = "responses"): SlideContent {
  if (rows.length < minimum) return { chart: [], notes: [hidden] };
  const counts = new Map<string, number>();
  for (const row of rows) {
    const value = valueOf(row);
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  const chart = [...counts].filter(([, count]) => count >= minimum).map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value).slice(0, 7);
  return { chart, notes: [label, total >= minimum ? `${total} ${answerLabel}` : missing,
    ...chart.slice(0, 3).map(({ label, value }) => `${label} · ${Math.round(value / total * 100)}%`),
    ...(total >= minimum ? ["Categories with fewer than five answers are withheld."] : [])] };
}

function scores(rows: MesRow[], key: string) {
  return rows.flatMap(({ answers }) => {
    const value = answers[key];
    return value && /^(?:10|[0-9])$/.test(value) ? [Number(value)] : [];
  });
}

function standards(rows: MesRow[], area: Metric[]): SlideContent {
  if (rows.length < minimum) return { chart: [], notes: [hidden], metric: "Experience score · Withheld" };
  const metrics = area.flatMap(([key, label]) => {
    const values = scores(rows, key);
    if (values.length < minimum) return [];
    const sum = values.reduce((a, b) => a + b, 0);
    return [{ label, value: sum / values.length, sum, n: values.length }];
  });
  if (!metrics.length) return { chart: [], notes: [missing], metric: "Experience score · Unavailable" };
  const sum = metrics.reduce((total, metric) => total + metric.sum, 0);
  const count = metrics.reduce((total, metric) => total + metric.n, 0);
  const spread = [...metrics].sort((a, b) => b.value - a.value);
  return {
    chart: metrics.map(({ label, value }) => ({ label, value: Number(value.toFixed(1)) })),
    notes: ["Inferences", `Strongest: ${spread[0].label} (${spread[0].value.toFixed(1)}/10)`,
      ...(spread.length > 1 ? [`Review: ${spread.at(-1)!.label} (${spread.at(-1)!.value.toFixed(1)}/10)`] : []),
      `${count} ratings across ${metrics.length} ${metrics.length === 1 ? "question" : "questions"}`],
    metric: `Experience score · ${Math.round(sum / count * 10)}% of maximum`, max: 10, unit: "/10",
  };
}

function leadershipScore(rows: MesRow[]): SlideContent {
  const ratings = scores(rows, "AO");
  if (ratings.length < minimum) return { chart: [], notes: [rows.length < minimum ? hidden : missing], metric: "Leadership promoter score · Withheld" };
  const promoters = ratings.filter((value) => value >= 9).length;
  const detractors = ratings.filter((value) => value <= 6).length;
  const chart = [
    { label: "Promoters (9–10)", value: promoters },
    { label: "Passives (7–8)", value: ratings.length - promoters - detractors },
    { label: "Detractors (0–6)", value: detractors },
  ].filter((item) => item.value >= minimum);
  return { chart, notes: ["Recommendation as a leadership development experience", `${ratings.length} ratings`,
    "Promoter share minus detractor share.", "Categories with fewer than five answers are withheld."],
    metric: `Leadership promoter score · ${Math.round((promoters - detractors) / ratings.length * 100)}` };
}

function reportSlides(rows: MesRow[], directory: MesDirectory) {
  const departments = new Map(directory.departments.map(({ id, label }) => [id, label]));
  const slides = new Map<number, SlideContent>([
    [2, distribution(rows, (row) => roles[row.role] ?? "Unmapped", "Current role")],
    [3, distribution(rows, (row) => departments.get(row.department) ?? "Unmapped", "Current portfolio")],
    [5, distribution(rows, (row) => row.answers.BC, "Willingness to apply for higher leadership roles", "answers. The survey used categories.")],
    [6, distribution(rows, (row) => leadershipPosition(row.answers.BD ?? ""), "Preferred leadership positions", "recognized answers")],
    [7, distribution(rows, (row) => row.answers.BF, "Main reasons for staying", "answers")],
    [8, leadershipScore(rows)],
  ]);
  const groups = [
    { start: 10, role: "junior_manager", areas: detailedAreas },
    { start: 17, role: "senior_manager", areas: detailedAreas },
    { start: 24, role: "vice_president", areas: combinedAreas },
    { start: 29, role: "lcp", areas: combinedAreas },
    { start: 34, role: null, areas: combinedAreas },
  ];
  for (const { start, role, areas } of groups) {
    const members = role ? rows.filter((row) => row.role === role) : rows;
    areas.forEach((area, index) => slides.set(start + index, standards(members, area)));
  }
  return slides;
}

const escapeXml = (value: string) => value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/[<>&"']/g,
  (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[char]!);

function replaceText(shape: string, lines: string[], size?: number) {
  const firstStyle = shape.match(/<a:rPr\b[^>]*(?:\/>|>[\s\S]*?<\/a:rPr>)/)?.[0] ?? '<a:rPr lang="en-US"/>';
  const style = !size ? firstStyle : firstStyle.includes(' sz=')
    ? firstStyle.replace(/ sz="\d+"/, ` sz="${size}"`) : firstStyle.replace("<a:rPr", `<a:rPr sz="${size}"`);
  const alignment = shape.match(/<a:pPr\b[^>]*\balgn="([^"]+)"/)?.[1];
  const properties = alignment ? `<a:pPr algn="${alignment}"/>` : "";
  const paragraphs = lines.map((line) => `<a:p>${properties}<a:r>${style}<a:t>${escapeXml(line)}</a:t></a:r></a:p>`).join("");
  return shape.replace(/<a:p(?:\s[^>]*)?>[\s\S]*<\/a:p>/, () => paragraphs);
}

function fillChart(placeholder: string, chart: SlideContent, nextId: () => number) {
  if (!chart.chart.length) return replaceText(placeholder, ["No chart available"], 1200);
  const position = placeholder.match(/<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/);
  if (!position) throw new Error("MES template chart area is missing its position.");
  const [x, y, width, height] = position.slice(1).map(Number);
  const maximum = chart.max ?? Math.max(...chart.chart.map((row) => row.value), 1);
  const rowHeight = Math.min(510000, Math.floor((height - 120000) / chart.chart.length));
  const chartWidth = width - 180000;
  const shape = (left: number, top: number, w: number, h: number, fill: string, label?: string) => {
    const id = nextId();
    const text = label === undefined ? "" : `<p:txBody><a:bodyPr lIns="0" rIns="0" tIns="0" bIns="0"><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="1050"><a:solidFill><a:srgbClr val="202F42"/></a:solidFill><a:latin typeface="Arial"/></a:rPr><a:t>${escapeXml(label)}</a:t></a:r></a:p></p:txBody>`;
    return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="MES chart ${id}"/><p:cNvSpPr${label ? ' txBox="1"' : ""}/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${left}" y="${top}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill ? `<a:solidFill><a:srgbClr val="${fill}"/></a:solidFill>` : "<a:noFill/>"}<a:ln><a:noFill/></a:ln></p:spPr>${text}</p:sp>`;
  };
  return chart.chart.map(({ label, value }, index) => {
    const top = y + 70000 + index * rowHeight;
    const barWidth = Math.max(1, Math.round(chartWidth * value / maximum));
    const labelText = `${label} · ${value}${chart.unit ?? ""}`;
    return shape(x + 90000, top, chartWidth, 220000, "", labelText)
      + shape(x + 90000, top + 235000, chartWidth, 95000, "E6EEF5")
      + shape(x + 90000, top + 235000, barWidth, 95000, "037EF3");
  }).join("");
}

export async function renderMesTemplatePptx(
  data: { title?: string; rows: MesRow[] }, directory: MesDirectory, scope: string, presenter: string,
) {
  const template = await readFile(path.join(process.cwd(), "lib", "mes", "official-template.pptx"));
  const zip = await JSZip.loadAsync(template);
  const slides = reportSlides(mesScopeRows(data.rows, scope), directory);
  const [kind, id] = scope.split(":");
  const scopeLabel = kind === "team" ? directory.teams.find((team) => team.id === id)?.label
    : kind === "department" ? directory.departments.find((department) => department.id === id)?.label : "";
  const survey = data.title ?? "Membership Experience Survey";
  for (let n = 1; n <= 38; n++) {
    const file = `ppt/slides/slide${n}.xml`;
    const slide = zip.file(file);
    if (!slide) throw new Error(`Missing MES template slide ${n}.`);
    const source = await slide.async("string");
    if (n === 1) {
      zip.file(file, source
        .replace("<a:t>AIESEC in XYZ</a:t>", "<a:t>AIESEC in Bengaluru</a:t>")
        .replace("<a:t>[NAME]</a:t>", () => `<a:t>${escapeXml(presenter)}</a:t>`));
      continue;
    }
    const content = slides.get(n);
    let shapeId = 10000;
    const xml = source.replace(/<p:sp(?:\s[^>]*)?>[\s\S]*?<\/p:sp>/g, (shape) => {
      const text = [...shape.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((match) => match[1]).join("").replace(/\s+/g, " ").trim();
      if (text === "AIESEC in XYZ") return replaceText(shape, [scopeLabel ? `AIESEC in Bengaluru · ${scopeLabel}` : "AIESEC in Bengaluru"]);
      if (text === "October 2026") return replaceText(shape, [survey], 1500);
      if (!content) return shape;
      if (/^Paste a chart/i.test(text)) return fillChart(shape, content, () => shapeId++);
      if (/^(TOTAL PERCENTAGE|LEADERSHIP PROMOTER SCORE:)/.test(text)) {
        return replaceText(shape, [content.metric ?? "Score unavailable"], 1400);
      }
      if (/^(Total No\. of Responses:|INFERENCES:|On a scale|which leadership role|If yes, what is)/i.test(text)) {
        return replaceText(shape, content.notes, 1150);
      }
      return shape;
    });
    zip.file(file, xml);
  }
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
