"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteCalendarEvent, sendCalendarEventReminder } from "@/lib/actions/calendar";
import { EditEventDialog } from "./event-dialogs";
import type { CalendarEventFormValues } from "@/lib/validation/calendar";
import type { Database } from "@/lib/types/database.types";
import type { SchedulableTribe } from "@/lib/pdp-tribes/access";

type Role = Database["public"]["Enums"]["user_role"];

export function EventActions({
  eventId,
  role,
  tribes,
  defaultValues,
}: {
  eventId: string;
  role: Role;
  tribes: SchedulableTribe[];
  defaultValues: CalendarEventFormValues;
}) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleRemind() {
    setIsPending(true);
    try {
      const { notified } = await sendCalendarEventReminder(eventId);
      toast.success(`Reminder sent to ${notified} people`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to send reminder");
    } finally {
      setIsPending(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm("Delete this event?")) return;
    setIsPending(true);
    try {
      await deleteCalendarEvent(eventId);
      toast.success("Event deleted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete event");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="flex gap-2 pt-1">
      <EditEventDialog eventId={eventId} role={role} tribes={tribes} defaultValues={defaultValues} />
      <Button variant="outline" size="sm" onClick={handleRemind} disabled={isPending}>
        Send reminder now
      </Button>
      <Button variant="destructive" size="sm" onClick={handleDelete} disabled={isPending}>
        Delete
      </Button>
    </div>
  );
}
