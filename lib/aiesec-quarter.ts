// AIESEC quarters: Q1 = Feb–Apr, Q2 = May–Jul, Q3 = Aug–Oct, Q4 = Nov–Jan.
// Q4 runs into the next calendar year, so January belongs to the previous
// year's Q4 (Jan 2027 is part of "Q4 2026").

export type AiesecQuarter = {
  year: number; // the year the quarter starts in
  quarter: 1 | 2 | 3 | 4;
  key: string; // "YYYY-Qn"
  start: string; // first day, YYYY-MM-DD
  end: string; // day after the last day, YYYY-MM-DD (exclusive)
  months: string[]; // first-of-month dates, YYYY-MM-01
  label: string; // "Q3 2026 (Aug – Oct)"
};

const pad = (n: number) => String(n).padStart(2, "0");
const firstOfMonth = (year: number, monthIndex: number) => {
  const d = new Date(year, monthIndex, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
};

export function aiesecQuarter(year: number, quarter: number): AiesecQuarter {
  const q = Math.min(4, Math.max(1, Math.trunc(quarter))) as 1 | 2 | 3 | 4;
  const startMonth = 1 + (q - 1) * 3; // Feb = 1 (0-based)
  const months = [0, 1, 2].map((i) => firstOfMonth(year, startMonth + i));
  const short = (monthIndex: number) => new Date(year, monthIndex, 1).toLocaleDateString("en-IN", { month: "short" });
  return {
    year,
    quarter: q,
    key: `${year}-Q${q}`,
    start: months[0],
    end: firstOfMonth(year, startMonth + 3),
    months,
    label: `Q${q} ${year} (${short(startMonth)} – ${short(startMonth + 2)})`,
  };
}

// The AIESEC quarter containing a date (local calendar).
export function aiesecQuarterOf(date: Date): AiesecQuarter {
  const month = date.getMonth(); // 0 = Jan
  const year = month === 0 ? date.getFullYear() - 1 : date.getFullYear();
  const shifted = (month + 11) % 12; // Feb -> 0, Jan -> 11
  return aiesecQuarter(year, Math.floor(shifted / 3) + 1);
}

// Parses "YYYY-Qn"; null if malformed.
export function aiesecQuarterFromKey(key: string | null | undefined): AiesecQuarter | null {
  const match = /^(\d{4})-Q([1-4])$/.exec(key ?? "");
  return match ? aiesecQuarter(Number(match[1]), Number(match[2])) : null;
}

export function shiftAiesecQuarter(q: AiesecQuarter, delta: number): AiesecQuarter {
  const index = q.year * 4 + (q.quarter - 1) + delta;
  return aiesecQuarter(Math.floor(index / 4), (index % 4) + 1);
}
