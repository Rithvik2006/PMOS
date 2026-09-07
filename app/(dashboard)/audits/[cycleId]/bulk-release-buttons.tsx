"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  bulkReleaseInitialResults,
  bulkReleaseFinalResults,
  bulkUpdateCorrectionWindow,
} from "@/lib/actions/audit-finalize";
import { istInputToISOString } from "@/lib/date";

export function BulkReleaseButtons({
  cycleId,
  eligibleInitialCount,
  eligibleFinalCount,
  eligibleWindowEditCount,
}: {
  cycleId: string;
  eligibleInitialCount: number;
  eligibleFinalCount: number;
  // Already released their initial result, not yet finalized-and-released —
  // i.e. currently in the correction phase, so their window can be edited.
  eligibleWindowEditCount: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [windowStart, setWindowStart] = useState("");
  const [windowEnd, setWindowEnd] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [editWindowStart, setEditWindowStart] = useState("");
  const [editWindowEnd, setEditWindowEnd] = useState("");
  const [isPending, setIsPending] = useState(false);

  async function handleReleaseInitial() {
    setIsPending(true);
    try {
      const { released } = await bulkReleaseInitialResults(cycleId, {
        correction_window_start: istInputToISOString(windowStart),
        correction_window_end: istInputToISOString(windowEnd),
      });
      toast.success(`Released initial result to ${released} Team Leader(s)`);
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to release");
    } finally {
      setIsPending(false);
    }
  }

  async function handleUpdateWindow() {
    setIsPending(true);
    try {
      const { updated } = await bulkUpdateCorrectionWindow(cycleId, {
        correction_window_start: istInputToISOString(editWindowStart),
        correction_window_end: istInputToISOString(editWindowEnd),
      });
      toast.success(`Correction window updated for ${updated} Team Leader(s)`);
      setEditOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update the correction window");
    } finally {
      setIsPending(false);
    }
  }

  async function handleReleaseFinal() {
    setIsPending(true);
    try {
      const { released } = await bulkReleaseFinalResults(cycleId);
      toast.success(`Released final status to ${released} Team Leader(s)`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to release");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger render={<Button variant="outline" disabled={isPending || eligibleInitialCount === 0} />}>
            Release initial results to all ({eligibleInitialCount})
          </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Release initial results & open correction window</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              This releases every reviewed submission's initial result to its Team Leader at once, with the same
              correction window for all of them.
            </p>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Correction window opens (IST)</label>
              <Input type="datetime-local" value={windowStart} onChange={(e) => setWindowStart(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Correction deadline (IST)</label>
              <Input type="datetime-local" value={windowEnd} onChange={(e) => setWindowEnd(e.target.value)} />
            </div>
            <DialogFooter>
              <Button onClick={handleReleaseInitial} disabled={isPending || !windowStart || !windowEnd}>
                Release to all
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogTrigger render={<Button variant="outline" disabled={isPending || eligibleWindowEditCount === 0} />}>
          Edit correction window ({eligibleWindowEditCount})
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit the correction window</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Changes the correction window for every Team Leader currently in the correction phase (initial result
              released, not yet finalized) — for fixing a mistake in the window, not just extending one person's
              deadline.
            </p>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Correction window opens (IST)</label>
              <Input
                type="datetime-local"
                value={editWindowStart}
                onChange={(e) => setEditWindowStart(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Correction deadline (IST)</label>
              <Input type="datetime-local" value={editWindowEnd} onChange={(e) => setEditWindowEnd(e.target.value)} />
            </div>
            <DialogFooter>
              <Button onClick={handleUpdateWindow} disabled={isPending || !editWindowStart || !editWindowEnd}>
                Update window
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
      <Button onClick={handleReleaseFinal} disabled={isPending || eligibleFinalCount === 0}>
        Release final status to all ({eligibleFinalCount})
      </Button>
    </div>
  );
}
