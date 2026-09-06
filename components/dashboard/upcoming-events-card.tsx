import Link from "next/link";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { CalendarDays, MapPin, Clock } from "lucide-react";
import { EVENT_MODE_LABELS, type EventMode } from "@/lib/validation/calendar";
import type { UpcomingEvent } from "@/lib/dashboard-data";

function dateBadge(dateStr: string): { month: string; day: number } {
  const d = new Date(dateStr + "T00:00:00");
  return { month: d.toLocaleDateString("en-US", { month: "short" }).toUpperCase(), day: d.getDate() };
}

export function UpcomingEventsCard({ events }: { events: UpcomingEvent[] }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarDays className="size-4" /> Upcoming Events
        </CardTitle>
        <Link href="/calendar" className="text-primary text-xs hover:underline">
          View Calendar →
        </Link>
      </CardHeader>
      <CardContent className="space-y-3">
        {events.length === 0 ? (
          <p className="text-muted-foreground text-sm">No upcoming events.</p>
        ) : (
          events.map((e) => {
            const { month, day } = dateBadge(e.event_date);
            return (
              <div key={e.id} className="flex items-start gap-3 rounded-md border p-3">
                <div className="bg-primary/10 text-primary flex w-12 shrink-0 flex-col items-center rounded-md py-1.5 leading-none">
                  <span className="text-[10px] font-semibold">{month}</span>
                  <span className="mt-0.5 text-lg font-bold">{day}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{e.title}</p>
                  <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                    {e.location_detail && (
                      <span className="flex items-center gap-1">
                        <MapPin className="size-3" /> {EVENT_MODE_LABELS[e.mode as EventMode] ?? e.mode}
                      </span>
                    )}
                    {e.event_time && (
                      <span className="flex items-center gap-1">
                        <Clock className="size-3" /> {e.event_time}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
