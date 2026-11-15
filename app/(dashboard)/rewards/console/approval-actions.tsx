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
  reviveRejectedRewardEntry,
  unapproveRewardEntry,
} from "@/lib/actions/rewards";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";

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

// Approve with a picker: choose which entries of this submission to approve,
// and for an entry counted more than once ("OC applied × 2") how many of
// them. Everything is ticked at its full quantity by default, so approving
// it all is still one click + confirm; anything left unticked stays pending
// (approve it later, or reject it). A single entry counted once has nothing
// to choose, so it uses the plain ApproveButton instead.
export function ApproveSelectedDialog({
  memberName,
  periodLabel,
  items,
}: {
  memberName: string;
  periodLabel: string;
  items: { id: string; label: string; points: number; note: string | null; multiplier: number }[];
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set(items.map((i) => i.id)));
  // How many of each to approve, as typed; an entry not listed here is
  // approved at its full quantity.
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  const quantityOf = (item: (typeof items)[number]) => (item.id in quantities ? Number(quantities[item.id]) : item.multiplier);
  const validQuantity = (item: (typeof items)[number]) => {
    const q = quantityOf(item);
    return Number.isFinite(q) && q > 0 && q <= item.multiplier && Math.round((item.points * q) / item.multiplier) !== 0;
  };
  // What an entry is worth at the quantity chosen for it.
  const pointsOf = (item: (typeof items)[number]) =>
    validQuantity(item) ? Math.round((item.points * quantityOf(item)) / item.multiplier) : item.points;
  const chosen = items.filter((i) => selected.has(i.id));
  const selectedTotal = chosen.reduce((sum, i) => sum + pointsOf(i), 0);
  const reducedCount = chosen.filter((i) => validQuantity(i) && quantityOf(i) !== i.multiplier).length;
  const invalid = chosen.some((i) => !validQuantity(i));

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
    const reduced: Record<string, number> = {};
    for (const item of chosen) if (quantityOf(item) !== item.multiplier) reduced[item.id] = quantityOf(item);
    const { error, approved } = await approveRewardEntries([...selected], reduced);
    setIsPending(false);
    if (error) {
      toast.error(error);
      return;
    }
    const cut = reducedCount > 0 ? ` (${reducedCount} at a lower quantity)` : "";
    toast.success(
      approved === items.length
        ? `Submission approved${cut}`
        : `${approved} of ${items.length} approved${cut} — the rest are still pending`,
    );
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setSelected(new Set(items.map((i) => i.id)));
          setQuantities({});
        }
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
              <div key={item.id} className="px-3 py-2">
                <label className="flex cursor-pointer items-start gap-3">
                  <Checkbox
                    className="mt-0.5"
                    checked={selected.has(item.id)}
                    onCheckedChange={(v) => toggle(item.id, !!v)}
                  />
                  <span className="min-w-0 flex-1 text-sm">
                    {item.label}
                    {item.multiplier !== 1 && <span className="text-muted-foreground"> × {item.multiplier}</span>}
                    {item.note && <span className="text-muted-foreground block text-xs">{item.note}</span>}
                  </span>
                  <span className={`text-sm font-medium ${item.points < 0 ? "text-destructive" : "text-success"}`}>
                    {pointsOf(item) >= 0 ? "+" : ""}
                    {pointsOf(item)}
                  </span>
                </label>
                {item.multiplier > 1 && selected.has(item.id) && (
                  <div className="mt-2 flex items-center gap-2 pl-7 text-sm">
                    <span>Approve</span>
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={Number.isInteger(item.multiplier) ? 1 : 0.1}
                      max={item.multiplier}
                      step={Number.isInteger(item.multiplier) ? 1 : 0.1}
                      value={quantities[item.id] ?? String(item.multiplier)}
                      onChange={(e) => setQuantities((prev) => ({ ...prev, [item.id]: e.target.value }))}
                      aria-label={`How many of ${item.label} to approve`}
                      aria-invalid={!validQuantity(item)}
                      className="h-8 w-20"
                    />
                    <span>of {item.multiplier}</span>
                    {!validQuantity(item) && <span className="text-destructive text-xs">Enter 1 to {item.multiplier}</span>}
                  </div>
                )}
              </div>
            ))}
          </div>
          <p className="text-muted-foreground text-xs">
            Anything you leave unticked stays pending. Lowering a quantity approves just that many; the rest of that
            entry is dropped.
          </p>
        </div>
        <DialogFooter>
          <Button onClick={handleApprove} disabled={isPending || selected.size === 0 || invalid}>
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

// A rejected entry's second chance (see reviveRejectedRewardEntry): approve
// it as it stands, or send it back to pending to be reviewed again.
export function RejectedEntryActions({ id }: { id: string }) {
  const [busy, setBusy] = useState<"approved" | "pending" | null>(null);
  const router = useRouter();

  async function revive(to: "approved" | "pending") {
    const question =
      to === "approved"
        ? "Approve this rejected entry? Its points will count."
        : "Move this rejected entry back to pending? It will show on this page to be reviewed again.";
    if (!confirm(question)) return;
    setBusy(to);
    const { error } = await reviveRejectedRewardEntry(id, to);
    setBusy(null);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success(to === "approved" ? "Approved" : "Moved back to pending");
    router.refresh();
  }

  return (
    <div className="flex shrink-0 gap-2">
      <Button size="sm" onClick={() => revive("approved")} disabled={busy !== null}>
        {busy === "approved" ? "Approving..." : "Approve"}
      </Button>
      <Button size="sm" variant="outline" onClick={() => revive("pending")} disabled={busy !== null}>
        {busy === "pending" ? "Moving..." : "Back to pending"}
      </Button>
    </div>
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
