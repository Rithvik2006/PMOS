import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { isOrgManager } from "@/lib/auth/guards";
import { Button } from "@/components/ui/button";
import { MonthCalendar, type CalendarEventLite } from "./month-calendar";
import {
  parseMonth,
  monthKey,
  monthLabel,
  adjacentMonth,
  buildMonthGrid,
  gridRange,
} from "@/lib/calendar-grid";
import type { EventMode, EventVisibility } from "@/lib/validation/calendar";

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { month: monthParam } = await searchParams;
  const { year, monthIndex } = parseMonth(monthParam);
  const weeks = buildMonthGrid(year, monthIndex);
  const { start, end } = gridRange(weeks);
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  const prev = adjacentMonth(year, monthIndex, -1);
  const next = adjacentMonth(year, monthIndex, 1);

  const supabase = await createClient();
  const { data: events } = await supabase
    .from("calendar_events")
    .select("*, creator:users!calendar_events_created_by_fkey(full_name)")
    .gte("event_date", start)
    .lte("event_date", end)
    .order("event_time", { ascending: true, nullsFirst: true });

  const eventsByDate: Record<string, CalendarEventLite[]> = {};
  for (const e of events ?? []) {
    const canManage = e.created_by === user.id || isOrgManager(user);
    const list = eventsByDate[e.event_date] ?? [];
    list.push({
      id: e.id,
      title: e.title,
      description: e.description,
      mode: e.mode as EventMode,
      location_detail: e.location_detail,
      event_date: e.event_date,
      event_time: e.event_time,
      visibility: e.visibility as EventVisibility,
      creatorName: e.creator?.full_name ?? null,
      formLink: e.form_link,
      canManage,
    });
    eventsByDate[e.event_date] = list;
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Calendar</h1>
          <p className="text-muted-foreground">Events and meetings</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            nativeButton={false}
            render={<Link href={`/calendar?month=${monthKey(prev.year, prev.monthIndex)}`} />}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="w-36 text-center font-medium">{monthLabel(year, monthIndex)}</span>
          <Button
            variant="outline"
            size="icon"
            nativeButton={false}
            render={<Link href={`/calendar?month=${monthKey(next.year, next.monthIndex)}`} />}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <MonthCalendar weeks={weeks} eventsByDate={eventsByDate} todayStr={todayStr} role={user.role} />
    </div>
  );
}
