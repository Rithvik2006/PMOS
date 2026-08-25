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
import { failNoSubmission } from "@/lib/actions/audit-finalize";

export function FailNoSubmissionDialog({
  cycleId,
  teamLeaderId,
  teamLeaderName,
}: {
  cycleId: string;
  teamLeaderId: string;
  teamLeaderName: string;
}) {
  const [open, setOpen] = useState(false);
  const [remarks, setRemarks] = useState("");
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  async function fail(immediate: boolean) {
    setIsPending(true);
    try {
      await failNoSubmission(cycleId, teamLeaderId, { remarks: remarks || null, immediate });
      toast.success(`${teamLeaderName} marked as failed`);
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to mark as failed");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="destructive" size="sm" />}>Fail (no submission)</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Fail {teamLeaderName} for not submitting</DialogTitle>
          <DialogDescription>
            The submission deadline has passed and no submission was received. Choose whether to fail them
            immediately (final, released right away — nothing to correct) or start the normal review process
            (initial fail, released and finalized later same as any other reviewed submission).
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Textarea
            placeholder="Remarks (optional)"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />
          <DialogFooter className="flex-col gap-2 sm:flex-col sm:items-stretch">
            <Button variant="outline" onClick={() => fail(false)} disabled={isPending}>
              Fail (start review process)
            </Button>
            <Button variant="destructive" onClick={() => fail(true)} disabled={isPending}>
              Fail immediately (final)
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
