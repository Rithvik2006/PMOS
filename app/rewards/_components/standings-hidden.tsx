import { Badge } from "@/components/ui/badge";
import { currentPeriod, formatPeriod } from "@/lib/period";

// Shown on the public Leaderboard/Recognitions pages until an org manager
// makes the standings public. The rows behind the blur are pure placeholders
// — no real data is fetched or sent while hidden.
export function StandingsHidden() {
  const month = formatPeriod(currentPeriod());
  const monthName = month.split(" ")[0];

  return (
    <div className="relative min-h-[26rem]">
      <div aria-hidden className="pointer-events-none space-y-3 blur-sm select-none">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="bg-background flex items-center gap-4 rounded-lg border p-4">
            <div className="bg-muted h-4 w-6 rounded" />
            <div className="bg-muted h-4 w-40 rounded" />
            <div className="bg-muted h-4 w-24 rounded" />
            <div className="bg-muted ml-auto h-4 w-16 rounded" />
          </div>
        ))}
      </div>
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="bg-background max-w-md space-y-3 rounded-2xl border p-8 text-center shadow-lg">
          <Badge variant="warning">Being finalised</Badge>
          <h2 className="text-xl font-semibold tracking-tight">{month} standings are out in a few days</h2>
          <p className="text-muted-foreground text-sm">
            RnR has been revamped for the new MC term and {monthName} is the first month of the cycle. Points are
            being finalised now — the full dashboard goes live here as soon as they are signed off.
          </p>
        </div>
      </div>
    </div>
  );
}
