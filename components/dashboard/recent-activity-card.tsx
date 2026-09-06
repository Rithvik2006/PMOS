import Link from "next/link";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Activity } from "lucide-react";
import { formatRelativeTime } from "@/lib/date";
import type { ActivitySummary } from "@/lib/dashboard-data";

export function RecentActivityCard({ items }: { items: ActivitySummary[] }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity className="size-4" /> Recent Activity
        </CardTitle>
        <Link href="/activity-log" className="text-primary text-xs hover:underline">
          View All →
        </Link>
      </CardHeader>
      <CardContent className="space-y-3">
        {items.length === 0 ? (
          <p className="text-muted-foreground text-sm">No recent activity.</p>
        ) : (
          items.map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-3 text-sm">
              <p className="min-w-0 truncate">
                <span className="font-medium">{a.actorName}</span>{" "}
                <span className="text-muted-foreground">{a.description}</span>
              </p>
              <span className="text-muted-foreground shrink-0 text-xs">{formatRelativeTime(a.createdAt)}</span>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
