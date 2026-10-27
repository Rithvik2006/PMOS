"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { updateAttendanceEvent } from "@/lib/actions/attendance";
import {
  ATTENDANCE_STATUSES,
  ATTENDANCE_STATUS_BADGE_VARIANT,
  ATTENDANCE_STATUS_LABELS,
} from "@/lib/validation/attendance";

type Status = (typeof ATTENDANCE_STATUSES)[number];

export type RecordedEvent = {
  key: string;
  eventName: string;
  eventDate: string;
  people: { id: string; name: string; group: string; status: Status; remarks: string | null }[];
};

const INITIAL_VISIBLE = 8;

// Every event recorded through Record Attendance, newest first, so an org
// manager can reopen one and correct it — e.g. someone marked Late who was
// actually Present — instead of adding a duplicate record.
export function RecordedEvents({ events }: { events: RecordedEvent[] }) {
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState<RecordedEvent | null>(null);
  const visible = showAll ? events : events.slice(0, INITIAL_VISIBLE);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recorded events</CardTitle>
        <p className="text-muted-foreground text-sm">Open an event to change anyone&apos;s status or remark.</p>
      </CardHeader>
      <CardContent className="p-0">
        {events.length === 0 ? (
          <p className="text-muted-foreground p-6 text-sm">No attendance recorded yet.</p>
        ) : (
          <ul className="divide-y">
            {visible.map((e) => {
              const counts = new Map<Status, number>();
              for (const p of e.people) counts.set(p.status, (counts.get(p.status) ?? 0) + 1);
              return (
                <li key={e.key} className="flex flex-wrap items-center gap-3 px-6 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{e.eventName}</p>
                    <p className="text-muted-foreground text-xs">
                      {e.eventDate} · {e.people.length} {e.people.length === 1 ? "person" : "people"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {ATTENDANCE_STATUSES.filter((s) => counts.get(s)).map((s) => (
                      <Badge key={s} variant={ATTENDANCE_STATUS_BADGE_VARIANT[s]}>
                        {counts.get(s)} {ATTENDANCE_STATUS_LABELS[s]}
                      </Badge>
                    ))}
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setEditing(e)}>
                    <Pencil className="size-3.5" />
                    Edit
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {events.length > INITIAL_VISIBLE && (
          <div className="border-t px-6 py-2">
            <Button variant="ghost" size="sm" onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Show fewer" : `Show all ${events.length} events`}
            </Button>
          </div>
        )}
      </CardContent>
      {editing && <EditEventDialog key={editing.key} event={editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function EditEventDialog({ event, onClose }: { event: RecordedEvent; onClose: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [eventName, setEventName] = useState(event.eventName);
  const [eventDate, setEventDate] = useState(event.eventDate);
  const [rows, setRows] = useState(event.people.map((p) => ({ ...p, remarks: p.remarks ?? "" })));
  const [setAll, setSetAll] = useState<Status | "">("");

  const update = (id: string, patch: Partial<{ status: Status; remarks: string }>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const changed = rows.filter((r) => {
    const orig = event.people.find((p) => p.id === r.id)!;
    return r.status !== orig.status || r.remarks.trim() !== (orig.remarks ?? "");
  }).length;
  const eventChanged = eventName.trim() !== event.eventName || eventDate !== event.eventDate;

  function save() {
    startTransition(async () => {
      try {
        const { updated } = await updateAttendanceEvent({
          record_ids: event.people.map((p) => p.id),
          event_name: eventName,
          event_date: eventDate,
          entries: rows.map((r) => ({ id: r.id, status: r.status, remarks: r.remarks })),
        });
        toast.success(updated === 0 ? "Nothing to change" : `Updated ${updated} record${updated === 1 ? "" : "s"}`);
        onClose();
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't save the changes");
      }
    });
  }

  // Grouped the way the page groups people: by team, SMs together.
  const groups = [...new Set(rows.map((r) => r.group))];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit recorded attendance</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <div className="space-y-1.5">
              <Label htmlFor="edit-event-name">Event name</Label>
              <Input id="edit-event-name" value={eventName} onChange={(e) => setEventName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-event-date">Date</Label>
              <Input id="edit-event-date" type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Set everyone to</span>
            <Select
              value={setAll}
              onValueChange={(v) => {
                if (!v) return;
                setSetAll(v as Status);
                setRows((rs) => rs.map((r) => ({ ...r, status: v as Status })));
              }}
            >
              <SelectTrigger className="w-44" aria-label="Set everyone to">
                <SelectValue>{(v: Status | "" | null) => (v ? ATTENDANCE_STATUS_LABELS[v] : "Choose…")}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {ATTENDANCE_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {ATTENDANCE_STATUS_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {groups.map((group) => (
            <div key={group} className="space-y-1">
              <p className="text-muted-foreground text-xs font-medium">{group}</p>
              <div className="divide-y rounded-md border">
                {rows
                  .filter((r) => r.group === group)
                  .map((r) => (
                    <div key={r.id} className="grid items-center gap-2 p-2 sm:grid-cols-[1fr_11rem_1fr]">
                      <span className="text-sm font-medium">{r.name}</span>
                      <Select value={r.status} onValueChange={(v) => v && update(r.id, { status: v as Status })}>
                        <SelectTrigger className="w-full" aria-label={`Status for ${r.name}`}>
                          <SelectValue>{(v: Status | null) => (v ? ATTENDANCE_STATUS_LABELS[v] : "")}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {ATTENDANCE_STATUSES.map((s) => (
                            <SelectItem key={s} value={s}>
                              {ATTENDANCE_STATUS_LABELS[s]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        value={r.remarks}
                        maxLength={500}
                        placeholder="Remark (optional)"
                        aria-label={`Remark for ${r.name}`}
                        onChange={(e) => update(r.id, { remarks: e.target.value })}
                      />
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
        <DialogFooter className="items-center gap-3">
          <span className="text-muted-foreground mr-auto text-xs">
            {changed > 0 || eventChanged
              ? `${changed} ${changed === 1 ? "person" : "people"} changed${eventChanged ? " · event details changed" : ""}`
              : "No changes yet"}
          </span>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending || (changed === 0 && !eventChanged)}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
