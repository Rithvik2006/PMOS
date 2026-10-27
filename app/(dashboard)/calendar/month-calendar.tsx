"use client";

import { useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { EventActions } from "./event-actions";
import { AddEventDialog } from "./event-dialogs";
import {
  EVENT_MODE_LABELS,
  EVENT_VISIBILITY_LABELS,
  type EventMode,
  type EventVisibility,
} from "@/lib/validation/calendar";
import type { MonthGridDay } from "@/lib/calendar-grid";
import type { Database } from "@/lib/types/database.types";
import type { SessionTarget } from "@/lib/pdp-tribes/access";

type Role = Database["public"]["Enums"]["user_role"];

export type CalendarEventLite = {
  id: string;
  title: string;
  description: string | null;
  mode: EventMode;
  location_detail: string | null;
  event_date: string;
  event_time: string | null;
  visibility: EventVisibility;
  pdpCategoryId: string | null;
  pdpSubcategoryId: string | null;
  tribeTitle: string | null;
  creatorName: string | null;
  formLink: string | null;
  remindBeforeMinutes: number | null;
  canManage: boolean;
};

const MODE_DOT_COLOR: Record<EventMode, string> = {
  offline: "bg-secondary-foreground",
  online: "bg-info",
  whatsapp: "bg-success",
};

const MODE_BADGE_VARIANT: Record<EventMode, "info" | "success" | "secondary"> = {
  offline: "secondary",
  online: "info",
  whatsapp: "success",
};

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function MonthCalendar({
  weeks,
  eventsByDate,
  todayStr,
  role,
  tribes,
}: {
  weeks: MonthGridDay[][];
  eventsByDate: Record<string, CalendarEventLite[]>;
  todayStr: string;
  role: Role;
  tribes: SessionTarget[];
}) {
  const flatDates = weeks.flat().map((d) => d.date);
  const [selected, setSelected] = useState(flatDates.includes(todayStr) ? todayStr : flatDates[0]);

  const selectedEvents = eventsByDate[selected] ?? [];

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-md border">
        <div className="grid grid-cols-7 border-b bg-muted/40">
          {WEEKDAY_LABELS.map((w) => (
            <div key={w} className="label-caps p-2 text-center text-muted-foreground">
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {weeks.flat().map((day) => {
            const dayEvents = eventsByDate[day.date] ?? [];
            const isToday = day.date === todayStr;
            const isSelected = day.date === selected;
            return (
              <button
                key={day.date}
                type="button"
                onClick={() => setSelected(day.date)}
                className={cn(
                  "flex min-h-20 flex-col items-start gap-1 border-b border-r p-1.5 text-left transition-colors last:border-r-0",
                  !day.inMonth && "bg-muted/20 text-muted-foreground",
                  isSelected && "bg-primary/10",
                  "hover:bg-accent",
                )}
              >
                <span
                  className={cn(
                    "flex size-6 items-center justify-center text-sm",
                    isToday && "rounded-full bg-primary text-primary-foreground",
                  )}
                >
                  {Number(day.date.slice(8, 10))}
                </span>
                <div className="flex flex-wrap gap-0.5">
                  {dayEvents.slice(0, 4).map((e) => (
                    <span key={e.id} className={cn("size-1.5 rounded-full", MODE_DOT_COLOR[e.mode])} />
                  ))}
                  {dayEvents.length > 4 && (
                    <span className="font-mono text-[9px] text-muted-foreground">+{dayEvents.length - 4}</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="font-medium">
          {new Date(selected + "T00:00:00").toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </h2>
        {role !== "junior_manager" && <AddEventDialog role={role} defaultDate={selected} tribes={tribes} />}
      </div>

      {selectedEvents.length === 0 ? (
        <p className="text-muted-foreground text-sm">No events on this day.</p>
      ) : (
        <div className="space-y-3">
          {selectedEvents.map((event) => (
            <Card key={event.id}>
              <CardContent className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-medium">{event.title}</p>
                    <p className="text-muted-foreground text-sm">
                      {event.event_time ? event.event_time : "All day"} · Added by{" "}
                      {event.creatorName ?? "—"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Badge variant={MODE_BADGE_VARIANT[event.mode]}>{EVENT_MODE_LABELS[event.mode]}</Badge>
                    <Badge variant="outline">
                      {event.visibility === "pdp_tribe" ? `PDP tribe · ${event.tribeTitle ?? "—"}` : EVENT_VISIBILITY_LABELS[event.visibility]}
                    </Badge>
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
                {event.formLink && (
                  <p className="text-sm">
                    <span className="label-caps text-muted-foreground mr-2">RSVP form</span>
                    <a
                      href={event.formLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline"
                    >
                      {event.formLink}
                    </a>
                  </p>
                )}
                <div className="flex gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    nativeButton={false}
                    render={<Link href={`/calendar/${event.id}/rsvp`} prefetch={false} />}
                  >
                    {event.visibility === "pdp_tribe" && role === "junior_manager" ? "RSVP for this session" : "RSVP"}
                  </Button>
                  {event.canManage && (
                    <EventActions
                      eventId={event.id}
                      role={role}
                      tribes={tribes}
                      defaultValues={{
                        title: event.title,
                        description: event.description ?? "",
                        mode: event.mode,
                        location_detail: event.location_detail ?? "",
                        event_date: event.event_date,
                        event_time: event.event_time ?? "",
                        visibility: event.visibility,
                        pdp_category_id: event.pdpCategoryId ?? "",
                        pdp_subcategory_id: event.pdpSubcategoryId ?? "",
                        remind_before_minutes: event.remindBeforeMinutes,
                        form_link: event.formLink ?? "",
                      }}
                    />
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
