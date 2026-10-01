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
import {
  approveRewardBatch,
  approveRewardBatches,
  approveRewardEntries,
  rejectRewardBatch,
  deleteRewardEntry,
  unapproveRewardEntry,
} from "@/lib/actions/rewards";
import { Checkbox } from "@/components/ui/checkbox";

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

// Approve with a picker: choose which entries of this submission to approve.
// Everything is ticked by default, so approving it all is still one click +
// confirm; anything left unticked stays pending (approve it later, or reject
// it). A single-entry submission has nothing to choose, so it uses the plain
// ApproveButton instead.
export function ApproveSelectedDialog({
  memberName,
  periodLabel,
  items,
}: {
  memberName: string;
  periodLabel: string;
  items: { id: string; label: string; points: number; note: string | null }[];
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set(items.map((i) => i.id)));
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  const selectedTotal = items.filter((i) => selected.has(i.id)).reduce((sum, i) => sum + i.points, 0);

  function toggle(id: string, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function handleApprove() {
    setIsPending(true);
    const { error, approved } = await approveRewardEntries([...selected]);
    setIsPending(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success(
      approved === items.length ? "Submission approved" : `${approved} of ${items.length} approved — the rest are still pending`,
    );
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setSelected(new Set(items.map((i) => i.id)));
      }}
    >
      <DialogTrigger render={<Button size="sm" />}>Approve…</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Approve for {memberName} — {periodLabel}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              className="text-primary hover:underline"
              onClick={() => setSelected(new Set(selected.size === items.length ? [] : items.map((i) => i.id)))}
            >
              {selected.size === items.length ? "Clear all" : "Select all"}
            </button>
            <span className="text-muted-foreground">
              {selected.size} of {items.length} selected
            </span>
          </div>
          <div className="divide-y rounded-md border">
            {items.map((item) => (
              <label key={item.id} className="flex cursor-pointer items-start gap-3 px-3 py-2">
                <Checkbox
                  className="mt-0.5"
                  checked={selected.has(item.id)}
                  onCheckedChange={(v) => toggle(item.id, !!v)}
                />
                <span className="min-w-0 flex-1 text-sm">
                  {item.label}
                  {item.note && <span className="text-muted-foreground block text-xs">{item.note}</span>}
                </span>
                <span className={`text-sm font-medium ${item.points < 0 ? "text-destructive" : "text-success"}`}>
                  {item.points >= 0 ? "+" : ""}
                  {item.points}
                </span>
              </label>
            ))}
          </div>
          <p className="text-muted-foreground text-xs">Anything you leave unticked stays pending.</p>
        </div>
        <DialogFooter>
          <Button onClick={handleApprove} disabled={isPending || selected.size === 0}>
            {isPending
              ? "Approving..."
              : `Approve ${selected.size} (${selectedTotal >= 0 ? "+" : ""}${selectedTotal} pts)`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Moves an approved entry back to pending (see unapproveRewardEntry).
export function UnapproveButton({ id }: { id: string }) {
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  async function handleUnapprove() {
    if (!confirm("Move this back to pending? It will need approving again.")) return;
    setIsPending(true);
    const { error } = await unapproveRewardEntry(id);
    setIsPending(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success("Moved back to pending");
    router.refresh();
  }

  return (
    <Button size="sm" variant="outline" onClick={handleUnapprove} disabled={isPending}>
      {isPending ? "Unapproving..." : "Unapprove"}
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
