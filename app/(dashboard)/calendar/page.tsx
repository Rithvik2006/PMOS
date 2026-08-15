import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AddEventDialog } from "./event-dialogs";
import { EventActions } from "./event-actions";
import {
  EVENT_MODE_LABELS,
  EVENT_VISIBILITY_LABELS,
  type EventMode,
  type EventVisibility,
} from "@/lib/validation/calendar";

const MODE_BADGE_VARIANT: Record<EventMode, "info" | "success" | "secondary"> = {
  offline: "secondary",
  online: "info",
  whatsapp: "success",
};

export default async function CalendarPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);

  const [{ data: upcoming }, { data: past }] = await Promise.all([
    supabase
      .from("calendar_events")
      .select("*, creator:users!calendar_events_created_by_fkey(full_name)")
      .gte("event_date", today)
      .order("event_date", { ascending: true })
      .order("event_time", { ascending: true }),
    supabase
      .from("calendar_events")
      .select("*, creator:users!calendar_events_created_by_fkey(full_name)")
      .lt("event_date", today)
      .order("event_date", { ascending: false })
      .limit(20),
  ]);

  function EventCard({ event }: { event: NonNullable<typeof upcoming>[number] }) {
    const canManage = event.created_by === user!.id || ["administrator", "pm_manager", "lcp"].includes(user!.role);
    return (
      <Card key={event.id}>
        <CardContent className="space-y-2 p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-medium">{event.title}</p>
              <p className="text-muted-foreground text-sm">
                {event.event_date}
                {event.event_time ? ` · ${event.event_time}` : ""} · Added by {event.creator?.full_name ?? "—"}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Badge variant={MODE_BADGE_VARIANT[event.mode as EventMode]}>
                {EVENT_MODE_LABELS[event.mode as EventMode]}
              </Badge>
              <Badge variant="outline">{EVENT_VISIBILITY_LABELS[event.visibility as EventVisibility]}</Badge>
            </div>
          </div>
          {event.description && <p className="text-sm">{event.description}</p>}
          {event.location_detail && (
            <p className="text-sm">
              <span className="label-caps text-muted-foreground mr-2">
                {event.mode === "offline" ? "Place" : event.mode === "online" ? "Link" : "WhatsApp"}
              </span>
              {event.location_detail}
            </p>
          )}
          {canManage && <EventActions eventId={event.id} />}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Calendar</h1>
          <p className="text-muted-foreground">Events and meetings</p>
        </div>
        <AddEventDialog role={user.role} />
      </div>

      <div className="space-y-3">
        <h2 className="label-caps text-muted-foreground">Upcoming</h2>
        {!upcoming || upcoming.length === 0 ? (
          <p className="text-muted-foreground text-sm">No upcoming events.</p>
        ) : (
          upcoming.map((event) => <EventCard key={event.id} event={event} />)
        )}
      </div>

      {past && past.length > 0 && (
        <div className="space-y-3">
          <h2 className="label-caps text-muted-foreground">Past</h2>
          {past.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </div>
      )}
    </div>
  );
}
