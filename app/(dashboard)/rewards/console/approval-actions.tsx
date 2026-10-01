"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { approveRewardBatch, approveRewardBatches, rejectRewardBatch, deleteRewardEntry } from "@/lib/actions/rewards";

// Acts on every entry in one member's submission (batch_id) at once —
// approve/reject is a single member-wise decision, not one click per
// task/category within that submission.
export function ApproveButton({ batchId }: { batchId: string }) {
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  async function handleApprove() {
    setIsPending(true);
    try {
      await approveRewardBatch(batchId);
      toast.success("Submission approved");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to approve");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button size="sm" onClick={handleApprove} disabled={isPending}>
      {isPending ? "Approving..." : "Approve"}
    </Button>
  );
}

// Approves every pending submission from one Team Leader in one click.
export function ApproveAllButton({
  batchIds,
  teamLeaderName,
  totalPoints,
}: {
  batchIds: string[];
  teamLeaderName: string;
  totalPoints: number;
}) {
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  async function handleApproveAll() {
    const signed = `${totalPoints >= 0 ? "+" : ""}${totalPoints}`;
    if (
      !confirm(
        `Approve all ${batchIds.length} pending submission${batchIds.length === 1 ? "" : "s"} from ${teamLeaderName} (${signed} points)?`,
      )
    ) {
      return;
    }
    setIsPending(true);
    const { error, approved } = await approveRewardBatches(batchIds);
    setIsPending(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success(`${approved} submission${approved === 1 ? "" : "s"} approved`);
    router.refresh();
  }

  return (
    <Button size="sm" onClick={handleApproveAll} disabled={isPending}>
      {isPending ? "Approving..." : `Approve all (${batchIds.length})`}
    </Button>
  );
}

// Org managers can delete any entry; a Senior Manager can only delete their
// own still-pending submissions (RLS enforces both — see the
// reward_entries_delete policy). Callers only render this where that's
// already true, but the action itself is the real gate.
export function DeleteEntryButton({ id }: { id: string }) {
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  async function handleDelete() {
    if (!confirm("Delete this entry? This can't be undone.")) return;
    setIsPending(true);
    try {
      await deleteRewardEntry(id);
      toast.success("Entry deleted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete entry");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button size="sm" variant="ghost" onClick={handleDelete} disabled={isPending}>
      Delete
    </Button>
  );
}

export function RejectDialog({ batchId }: { batchId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  async function handleReject() {
    if (!reason.trim()) {
      toast.error("A reason is required");
      return;
    }
    setIsPending(true);
    try {
      await rejectRewardBatch(batchId, { reason });
      toast.success("Submission rejected");
      setOpen(false);
      setReason("");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to reject");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant="destructive" />}>Reject</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reject this points submission</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Reason</label>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="destructive" onClick={handleReject} disabled={isPending}>
              {isPending ? "Rejecting..." : "Reject"}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
