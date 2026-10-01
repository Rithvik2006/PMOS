import Link from "next/link";
import { formatWeekLabel, currentWeekStart } from "@/lib/week";

// One week at a time (instead of every week stacked under every Junior
// Manager) — used by the Performance page and the team tracker's Performance
// card so both stay the same. `basePath` is the page the tabs link back to.
export function WeekNav({
  basePath,
  period,
  weeks,
  selected,
}: {
  basePath: string;
  period: string;
  weeks: string[];
  selected: string;
}) {
  const thisWeek = currentWeekStart();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {weeks.map((w, i) => (
        <Link
          key={w}
          href={`${basePath}?period=${period}&week=${w}`}
          className={`rounded-md border px-3 py-1.5 text-sm ${
            w === selected ? "bg-primary text-primary-foreground border-primary" : "hover:bg-accent"
          }`}
        >
          <span className="font-medium">Week {i + 1}</span>
          <span className={w === selected ? "ml-2 opacity-80" : "text-muted-foreground ml-2"}>{formatWeekLabel(w)}</span>
          {w === thisWeek && <span className="ml-2 text-xs font-medium">· This week</span>}
        </Link>
      ))}
    </div>
  );
}
