import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { BarChart3 } from "lucide-react";
import type { DistributionBar } from "@/lib/dashboard-data";

export function BarListCard({
  title,
  bars,
  emptyLabel = "No data yet.",
}: {
  title: string;
  bars: DistributionBar[];
  emptyLabel?: string;
}) {
  const max = Math.max(1, ...bars.map((b) => b.value));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <BarChart3 className="size-4" /> {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {bars.length === 0 ? (
          <p className="text-muted-foreground text-sm">{emptyLabel}</p>
        ) : (
          bars.map((b) => (
            <div key={b.label} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">{b.label}</span>
                <span className="text-muted-foreground shrink-0">{b.value}</span>
              </div>
              <div className="bg-muted h-2 w-full overflow-hidden rounded-full">
                <div
                  className="bg-primary h-full rounded-full"
                  style={{ width: `${(b.value / max) * 100}%` }}
                />
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
