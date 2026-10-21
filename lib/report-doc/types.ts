// A report described once as data, then rendered two ways: as the web page
// (components/shared/report-doc-view.tsx) and as a downloadable PDF with
// the same headings, numbers, tables and charts (lib/report-doc/pdf.ts) —
// so the document matches the page without printing the website.

export const REPORT_COLORS = ["#037EF3", "#F59E0B", "#10B981", "#EF4444", "#8B5CF6", "#64748B"] as const;

export type ReportStat = { label: string; value: string; sub?: string };

export type ReportBlock =
  | { type: "heading"; text: string } // section heading
  | { type: "subheading"; text: string }
  | { type: "text"; text: string; muted?: boolean }
  | { type: "stats"; items: ReportStat[] }
  | {
      // Horizontal bars, one row per category; one or more series side by side.
      type: "bars";
      title?: string;
      series: string[];
      rows: { label: string; values: (number | null)[] }[];
      // Optional formatted value shown at the end of each row (e.g. "45/60 · 75%").
      valueLabels?: string[];
      max?: number; // fixed scale (e.g. 100 for percentages); default = largest value
      suffix?: string;
    }
  | {
      // Vertical columns over time (e.g. one per week).
      type: "columns";
      title?: string;
      series: string[];
      categories: string[];
      values: (number | null)[][]; // values[seriesIndex][categoryIndex]
      max?: number;
      height?: "compact" | "normal";
      suffix?: string;
    }
  | {
      type: "table";
      title?: string;
      columns: string[];
      rows: string[][];
      // Right-align these column indexes (numbers).
      numeric?: number[];
      empty?: string;
    }
  | { type: "list"; title?: string; items: { label?: string; text: string }[] };

export type ReportDoc = {
  title: string;
  subtitle: string;
  meta: string; // e.g. "Generated 21 Oct 2026, 2:15 pm"
  blocks: ReportBlock[];
};

export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null);

export const fmtNumber = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : Number.isInteger(n) ? n.toLocaleString("en-IN") : n.toLocaleString("en-IN", { maximumFractionDigits: 1 });

export const fmtPct = (n: number | null) => (n === null ? "—" : `${n}%`);

// Scale top for a column chart with 4 gridlines: whole-number data rounds
// up to a multiple of 4 so every gridline is a whole number.
export function columnScaleMax(values: (number | null)[], fixed?: number) {
  if (fixed !== undefined) return fixed;
  const nums = values.filter((v): v is number => v !== null);
  const max = Math.max(1, ...nums);
  return nums.every((v) => Number.isInteger(v)) ? Math.max(4, Math.ceil(max / 4) * 4) : max;
}
