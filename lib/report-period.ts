import { mondayOf } from "@/lib/week";

// Week / month / quarter reporting periods. Weeks are Monday-start and a
// week belongs to the month or quarter containing its Monday (same rule as
// weeksInMonth), so weekly data is never split or double counted.
// Quarters are calendar quarters (Q1 = Jan–Mar).

export const REPORT_PERIOD_KINDS = ["week", "month", "quarter"] as const;
export type ReportPeriodKind = (typeof REPORT_PERIOD_KINDS)[number];

export type ReportPeriod = {
  kind: ReportPeriodKind;
  key: string; // week: YYYY-MM-DD (Monday), month: YYYY-MM, quarter: YYYY-Qn
  start: string; // inclusive YYYY-MM-DD
  end: string; // exclusive YYYY-MM-DD
  label: string;
  weeks: string[]; // Mondays belonging to the period
  months: string[]; // first-of-month dates overlapping the period
};

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDate = (s: string) => new Date(`${s}T00:00:00`);

function addDays(date: string, days: number) {
  const d = parseDate(date);
  d.setDate(d.getDate() + days);
  return ymd(d);
}

function mondaysBetween(start: string, end: string) {
  const out: string[] = [];
  let d = mondayOf(parseDate(start));
  if (ymd(d) < start) d.setDate(d.getDate() + 7);
  while (ymd(d) < end) {
    out.push(ymd(d));
    d = new Date(d);
    d.setDate(d.getDate() + 7);
  }
  return out;
}

function monthsBetween(start: string, end: string) {
  const out: string[] = [];
  const d = parseDate(start);
  d.setDate(1);
  while (ymd(d) < end) {
    out.push(ymd(d));
    d.setMonth(d.getMonth() + 1);
  }
  return out;
}

export function currentPeriodKey(kind: ReportPeriodKind, today = new Date()): string {
  if (kind === "week") return ymd(mondayOf(today));
  if (kind === "month") return `${today.getFullYear()}-${pad(today.getMonth() + 1)}`;
  return `${today.getFullYear()}-Q${Math.floor(today.getMonth() / 3) + 1}`;
}

export function buildReportPeriod(kindParam: string | undefined, keyParam: string | undefined): ReportPeriod {
  const kind: ReportPeriodKind = (REPORT_PERIOD_KINDS as readonly string[]).includes(kindParam ?? "")
    ? (kindParam as ReportPeriodKind)
    : "month";
  let key = keyParam ?? "";

  if (kind === "week") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || Number.isNaN(parseDate(key).getTime())) key = currentPeriodKey("week");
    key = ymd(mondayOf(parseDate(key)));
    const end = addDays(key, 7);
    const endLabel = parseDate(addDays(key, 6)).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    const startLabel = parseDate(key).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    return { kind, key, start: key, end, label: `Week of ${startLabel} – ${endLabel}`, weeks: [key], months: monthsBetween(key, end) };
  }

  if (kind === "month") {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key)) key = currentPeriodKey("month");
    const start = `${key}-01`;
    const d = parseDate(start);
    d.setMonth(d.getMonth() + 1);
    const end = ymd(d);
    const label = parseDate(start).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    return { kind, key, start, end, label, weeks: mondaysBetween(start, end), months: [start] };
  }

  if (!/^\d{4}-Q[1-4]$/.test(key)) key = currentPeriodKey("quarter");
  const [year, q] = [Number(key.slice(0, 4)), Number(key.slice(6))];
  const start = `${year}-${pad((q - 1) * 3 + 1)}-01`;
  const endDate = new Date(year, q * 3, 1);
  const end = ymd(endDate);
  const first = parseDate(start).toLocaleDateString("en-IN", { month: "short" });
  const last = new Date(year, q * 3 - 1, 1).toLocaleDateString("en-IN", { month: "short" });
  return { kind, key, start, end, label: `Q${q} ${year} (${first} – ${last})`, weeks: mondaysBetween(start, end), months: monthsBetween(start, end) };
}

export function shiftReportPeriod(period: ReportPeriod, delta: number): string {
  if (period.kind === "week") return addDays(period.key, delta * 7);
  if (period.kind === "month") {
    const d = parseDate(`${period.key}-01`);
    d.setMonth(d.getMonth() + delta);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }
  const year = Number(period.key.slice(0, 4));
  const q = Number(period.key.slice(6));
  const index = year * 4 + (q - 1) + delta;
  return `${Math.floor(index / 4)}-Q${(index % 4) + 1}`;
}

export function shortWeekLabel(monday: string) {
  return parseDate(monday).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function shortMonthLabel(firstOfMonth: string) {
  return parseDate(firstOfMonth).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
}
