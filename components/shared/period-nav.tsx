import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { currentPeriod, formatPeriod, shiftPeriod } from "@/lib/period";

// Prev / month label / Next (and "Today" when away from the current month) for
// any page whose data is scoped to a month. The page reads `?period=` with
// parsePeriod() and passes the resolved period back in. `params` carries any
// other query params the page uses (e.g. a department filter) so switching
// month doesn't drop them.
export function PeriodNav({
  basePath,
  period,
  params,
}: {
  basePath: string;
  period: string;
  params?: Record<string, string | undefined>;
}) {
  const isCurrentPeriod = period === currentPeriod();

  function href(target: string | null) {
    const qs = new URLSearchParams();
    for (const [key, value] of Object.entries(params ?? {})) if (value) qs.set(key, value);
    if (target) qs.set("period", target);
    const query = qs.toString();
    return query ? `${basePath}?${query}` : basePath;
  }

  return (
    <div className="flex items-center gap-1">
      <Link
        href={href(shiftPeriod(period, -1))}
        className="hover:bg-accent inline-flex size-7 items-center justify-center rounded-md"
        aria-label="Previous month"
      >
        <ChevronLeft className="size-4" />
      </Link>
      <span className="min-w-32 text-center text-sm font-medium">{formatPeriod(period)}</span>
      <Link
        href={href(shiftPeriod(period, 1))}
        className="hover:bg-accent inline-flex size-7 items-center justify-center rounded-md"
        aria-label="Next month"
      >
        <ChevronRight className="size-4" />
      </Link>
      {!isCurrentPeriod && (
        <Link href={href(null)} className="text-primary ml-1 text-xs hover:underline">
          Today
        </Link>
      )}
    </div>
  );
}
