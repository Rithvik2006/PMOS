"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { updateEngagementAttendanceStatus } from "@/lib/actions/engagement";
import { MEETING_ATTENDANCE_STATUSES, MEETING_ATTENDANCE_LABELS } from "@/lib/validation/engagement";

export function AttendanceStatusOverride({
  attendanceId,
  currentStatus,
}: {
  attendanceId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [isPending, setIsPending] = useState(false);

  async function handleConfirm() {
    if (!pendingStatus) return;
    setIsPending(true);
    try {
      await updateEngagementAttendanceStatus(attendanceId, pendingStatus, reason);
      toast.success("Attendance updated");
      setOpen(false);
      setReason("");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) setPendingStatus(null);
      }}
    >
      <DialogTrigger>
        <Select
          value={currentStatus}
          onValueChange={(v) => {
            if (v && v !== currentStatus) {
              setPendingStatus(v);
              setOpen(true);
            }
          }}
        >
          <SelectTrigger className="w-44">
            <SelectValue>
              {(value: string | null) =>
                value ? MEETING_ATTENDANCE_LABELS[value as keyof typeof MEETING_ATTENDANCE_LABELS] : "Status"
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {MEETING_ATTENDANCE_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {MEETING_ATTENDANCE_LABELS[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Override attendance</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Changing from {MEETING_ATTENDANCE_LABELS[currentStatus as keyof typeof MEETING_ATTENDANCE_LABELS]} to{" "}
            {pendingStatus && MEETING_ATTENDANCE_LABELS[pendingStatus as keyof typeof MEETING_ATTENDANCE_LABELS]}.
          </p>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Reason for override</label>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why the correction?" />
          </div>
          <DialogFooter>
            <Button onClick={handleConfirm} disabled={isPending || !reason.trim()}>
              {isPending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
