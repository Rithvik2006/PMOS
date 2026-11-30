"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { categories, categoryLabels, rankedPortfolios, type Category, type PipelineResponse } from "@/lib/mb-pipeline/model";

export const categoryStyles: Record<Category | "", { card: string; badge: string; bar: string }> = {
  "1": { card: "border-t-emerald-500", badge: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300", bar: "bg-emerald-500" },
  "2": { card: "border-t-slate-500", badge: "bg-slate-500/15 text-slate-800 dark:text-slate-300", bar: "bg-slate-500" },
  "3": { card: "border-t-amber-500", badge: "bg-amber-500/15 text-amber-900 dark:text-amber-300", bar: "bg-amber-500" },
  "4.1": { card: "border-t-sky-500", badge: "bg-sky-500/15 text-sky-800 dark:text-sky-300", bar: "bg-sky-500" },
  "4.2": { card: "border-t-rose-500", badge: "bg-rose-500/15 text-rose-800 dark:text-rose-300", bar: "bg-rose-500" },
  "": { card: "border-t-zinc-400", badge: "bg-muted text-muted-foreground", bar: "bg-zinc-400" },
};

type ChartRow = { label: string; count: number; color: string };

function Distribution({ title, rows, scale }: { title: string; rows: ChartRow[]; scale?: number }) {
  const max = scale ?? Math.max(1, ...rows.map((row) => row.count));
  return <Card>
    <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
    <CardContent>
      {!rows.length && <p className="text-muted-foreground text-sm">No portfolio preferences recorded for this rank.</p>}
      <ul className="space-y-2.5">
        {rows.map(({ label, count, color }) => <li key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(54px,1fr)_auto] items-center gap-2 text-sm">
          <span>{label}</span>
          <span aria-hidden="true" className="bg-muted h-2.5 overflow-hidden rounded-full">
            <span className={`block h-full rounded-full ${color}`} style={{ width: `${count / max * 100}%` }} />
          </span>
          <span className="min-w-5 text-right tabular-nums">{count}</span>
        </li>)}
      </ul>
    </CardContent>
  </Card>;
}

export function PipelineCharts({ rows }: {
  rows: { category: Category | ""; portfolio: string; confirmed: boolean; preferences: PipelineResponse["preferences"] }[];
}) {
  if (!rows.length) return null;
  const confirmed = rows.filter((row) => row.confirmed).length;
  const portfolios = new Map<string, number>();
  for (const { portfolio } of rows) {
    const label = portfolio || "Unspecified";
    portfolios.set(label, (portfolios.get(label) ?? 0) + 1);
  }
  const rankCharts = ([1, 2] as const).map((rank) => {
    const counts = new Map<string, number>();
    for (const { preferences } of rows) {
      for (const label of rankedPortfolios(preferences, rank)) counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return [...counts].sort(([a, aCount], [b, bCount]) => bCount - aCount || a.localeCompare(b))
      .map(([label, count]) => ({ label, count, color: rank === 1 ? "bg-indigo-500" : "bg-teal-500" }));
  });
  const preferenceScale = Math.max(1, ...rankCharts.flat().map(({ count }) => count));
  const outcomes = [...categories, "" as const].map((category) => ({
    label: category ? categoryLabels[category] : "Uncategorised",
    count: rows.filter((row) => row.category === category).length,
    color: categoryStyles[category].bar,
  })).filter((row) => row.count > 0);
  return <section className="space-y-3" aria-labelledby="pipeline-charts">
    <h2 id="pipeline-charts" className="font-semibold">Pipeline overview</h2>
    <div className="grid gap-3 lg:grid-cols-3">
      <Distribution title="Outcomes" rows={outcomes} />
      <Distribution title="Review progress" rows={[
        { label: "Confirmed", count: confirmed, color: "bg-emerald-500" },
        { label: "Needs review", count: rows.length - confirmed, color: "bg-amber-500" },
      ]} />
      <Distribution title="Members by current portfolio" rows={[...portfolios].sort((a, b) => b[1] - a[1]).map(([label, count]) => ({ label, count, color: "bg-primary" }))} />
    </div>
    <h3 className="font-medium">Preferred MB portfolios</h3>
    <p className="text-muted-foreground text-sm">Counts reflect the ranks members marked on the form. If a member marked several portfolios at the same rank, each portfolio counts once for that member. Blank and N.A. answers are excluded.</p>
    <div className="grid gap-3 md:grid-cols-2">
      <Distribution title="First preference" rows={rankCharts[0]} scale={preferenceScale} />
      <Distribution title="Second preference" rows={rankCharts[1]} scale={preferenceScale} />
    </div>
  </section>;
}
