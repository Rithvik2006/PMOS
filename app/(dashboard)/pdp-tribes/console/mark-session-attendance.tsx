"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { markPdpSessionAttendance } from "@/lib/actions/pdp-tribes";
import { ATTENDANCE_STATUSES, ATTENDANCE_STATUS_LABELS } from "@/lib/validation/attendance";

type Status = (typeof ATTENDANCE_STATUSES)[number];

export type SessionRosterRow = {
  teamMemberId: string;
  name: string;
  // Their subcategory, shown for whole-category sessions.
  group?: string;
  rsvp: "attending" | "not_attending" | null;
  rsvpReason: string | null;
  status: Status | null;
  remarks: string | null;
};

// Everyone enrolled in the tribe, with their RSVP for reference. Unmarked
// people start from their RSVP: "attending" → Present, "not attending" →
// Excused absence, no reply → left for the responsible to choose.
export function MarkSessionAttendance({
  calendarEventId,
  title,
  date,
  roster,
  alreadyMarked,
}: {
  calendarEventId: string;
  title: string;
  date: string;
  roster: SessionRosterRow[];
  alreadyMarked: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const initial = () =>
    roster.map((r) => ({
      ...r,
      status: r.status ?? (r.rsvp === "attending" ? "present" : r.rsvp === "not_attending" ? "excused_absence" : null),
      remarks: r.remarks ?? "",
    }));
  const [rows, setRows] = useState(initial);

  const unset = rows.filter((r) => !r.status).length;

  function save() {
    const entries = rows
      .filter((r): r is typeof r & { status: Status } => !!r.status)
      .map((r) => ({ team_member_id: r.teamMemberId, status: r.status, remarks: r.remarks }));
    if (entries.length === 0) {
      toast.error("Choose a status for at least one person");
      return;
    }
    startTransition(async () => {
      try {
        await markPdpSessionAttendance({ calendar_event_id: calendarEventId, entries });
        toast.success(`Attendance saved for ${entries.length} ${entries.length === 1 ? "person" : "people"}`);
        setOpen(false);
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't save attendance");
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setRows(initial());
      }}
    >
      <DialogTrigger render={<Button size="sm" variant={alreadyMarked ? "outline" : "default"} />}>
        {alreadyMarked ? "Edit attendance" : "Mark attendance"}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            Attendance — {title} ({date})
          </DialogTitle>
        </DialogHeader>
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">No one is enrolled in this tribe.</p>
        ) : (
          <div className="divide-y rounded-md border">
            {rows.map((r) => (
              <div key={r.teamMemberId} className="grid items-center gap-2 p-2 sm:grid-cols-[1fr_11rem_1fr]">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {r.name}
                    {r.group && <span className="text-muted-foreground font-normal"> · {r.group}</span>}
                  </p>
                  <p className="text-muted-foreground truncate text-xs" title={r.rsvpReason ?? undefined}>
                    {r.rsvp === null ? (
                      "No RSVP"
                    ) : (
                      <>
                        RSVP:{" "}
                        <Badge variant={r.rsvp === "attending" ? "success" : "destructive"} className="px-1.5 py-0 text-[10px]">
                          {r.rsvp === "attending" ? "Attending" : "Not attending"}
                        </Badge>
                        {r.rsvpReason ? ` ${r.rsvpReason}` : ""}
                      </>
                    )}
                  </p>
                </div>
                <Select
                  value={r.status ?? ""}
                  onValueChange={(v) =>
                    v && setRows((rs) => rs.map((x) => (x.teamMemberId === r.teamMemberId ? { ...x, status: v as Status } : x)))
                  }
                >
                  <SelectTrigger className="w-full" aria-label={`Attendance for ${r.name}`}>
                    <SelectValue>{(v: Status | "" | null) => (v ? ATTENDANCE_STATUS_LABELS[v] : "Not marked")}</SelectValue>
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
                  onChange={(e) =>
                    setRows((rs) => rs.map((x) => (x.teamMemberId === r.teamMemberId ? { ...x, remarks: e.target.value } : x)))
                  }
                />
              </div>
            ))}
          </div>
        )}
        <DialogFooter className="items-center gap-3">
          <span className="text-muted-foreground mr-auto text-xs">
            {unset > 0 ? `${unset} not marked — they'll be left out` : "Everyone marked"}
          </span>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending || rows.length === 0}>
            {pending ? "Saving…" : "Save attendance"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
