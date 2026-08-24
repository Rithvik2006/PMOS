"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { deleteEngagementMeeting } from "@/lib/actions/engagement";

export function DeleteMeetingButton({
  meetingId,
  requireOverrideReason = false,
}: {
  meetingId: string;
  requireOverrideReason?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();

  async function handleDelete() {
    if (requireOverrideReason && !reason.trim()) {
      toast.error("A reason is required when deleting another team's meeting");
      return;
    }
    setDeleting(true);
    try {
      await deleteEngagementMeeting(meetingId, reason || undefined);
      toast.success("Meeting deleted");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete meeting");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" className="text-destructive" />}>
        Delete
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this meeting?</DialogTitle>
          <DialogDescription>
            This permanently deletes the meeting, its attendance record, and all uploaded files
            (agenda, presentation, MoM, screenshots). This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        {requireOverrideReason && (
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for deleting this team's meeting (required)"
          />
        )}
        <DialogFooter>
          <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
            {deleting ? "Deleting..." : "Delete permanently"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
