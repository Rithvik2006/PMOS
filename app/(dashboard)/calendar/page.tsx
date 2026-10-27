import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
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
import { getSessionTargets } from "@/lib/pdp-tribes/access";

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
    .select("*")
    .gte("event_date", start)
    .lte("event_date", end)
    .order("event_time", { ascending: true, nullsFirst: true });

  // "Added by" needs the creator's name even when the viewer's own RLS on
  // users wouldn't let them read that row directly (e.g. a Senior Manager
  // viewing an event an org manager created) — narrow admin-client lookup,
  // same basis as the RSVP page's cross-team name reads.
  const creatorIds = [...new Set((events ?? []).map((e) => e.created_by).filter((id): id is string => !!id))];
  const admin = createAdminClient();
  const { data: creators } =
    creatorIds.length > 0
      ? await admin.from("users").select("id, full_name").in("id", creatorIds)
      : { data: [] as { id: string; full_name: string }[] };
  const creatorNameById = new Map((creators ?? []).map((c) => [c.id, c.full_name]));

  // PDP sessions: which categories/subcategories this person can schedule
  // for (and so manage sessions of), and each session's category or
  // subcategory name.
  const tribes = await getSessionTargets(admin, user);
  const manageableTargets = new Set(tribes.map((t) => `${t.kind}:${t.id}`));
  const subIds = [...new Set((events ?? []).map((e) => e.pdp_subcategory_id).filter((id): id is string => !!id))];
  const catIds = [...new Set((events ?? []).map((e) => e.pdp_category_id).filter((id): id is string => !!id))];
  const [{ data: subRows }, { data: catRows }] = await Promise.all([
    subIds.length > 0
      ? admin.from("pdp_subcategories").select("id, title").in("id", subIds)
      : Promise.resolve({ data: [] as { id: string; title: string }[] }),
    catIds.length > 0
      ? admin.from("pdp_categories").select("id, title").in("id", catIds)
      : Promise.resolve({ data: [] as { id: string; title: string }[] }),
  ]);
  const subTitleById = new Map((subRows ?? []).map((t) => [t.id, t.title]));
  const catTitleById = new Map((catRows ?? []).map((t) => [t.id, t.title]));

  const eventsByDate: Record<string, CalendarEventLite[]> = {};
  for (const e of events ?? []) {
    const canManage =
      e.created_by === user.id ||
      isOrgManager(user) ||
      (!!e.pdp_subcategory_id && manageableTargets.has(`subcategory:${e.pdp_subcategory_id}`)) ||
      (!!e.pdp_category_id && manageableTargets.has(`category:${e.pdp_category_id}`));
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
      pdpCategoryId: e.pdp_category_id,
      pdpSubcategoryId: e.pdp_subcategory_id,
      tribeTitle: e.pdp_subcategory_id
        ? (subTitleById.get(e.pdp_subcategory_id) ?? null)
        : e.pdp_category_id
          ? `${catTitleById.get(e.pdp_category_id) ?? "—"} (whole category)`
          : null,
      creatorName: e.created_by ? (creatorNameById.get(e.created_by) ?? null) : null,
      formLink: e.form_link,
      remindBeforeMinutes: e.remind_before_minutes,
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

      <MonthCalendar weeks={weeks} eventsByDate={eventsByDate} todayStr={todayStr} role={user.role} tribes={tribes} />
    </div>
  );
}
