"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { extendCorrectionWindow } from "@/lib/actions/audit-finalize";
import { istInputToISOString, isoToISTInputValue } from "@/lib/date";

export function ExtendCorrectionWindowDialog({
  resultId,
  currentEnd,
}: {
  resultId: string;
  currentEnd: string;
}) {
  const [open, setOpen] = useState(false);
  const [newEnd, setNewEnd] = useState(isoToISTInputValue(currentEnd));
  const [reason, setReason] = useState("");
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  async function handleSave() {
    setIsPending(true);
    try {
      await extendCorrectionWindow(resultId, istInputToISOString(newEnd), reason || undefined);
      toast.success("Correction window extended");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to extend correction window");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>Extend correction window</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Extend correction window</DialogTitle>
          <DialogDescription>
            Gives just this person extra time to resubmit corrections past the window everyone else got.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">New correction deadline (IST)</label>
            <Input type="datetime-local" value={newEnd} onChange={(e) => setNewEnd(e.target.value)} />
          </div>
          <Textarea placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <DialogFooter>
            <Button onClick={handleSave} disabled={isPending}>
              {isPending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
