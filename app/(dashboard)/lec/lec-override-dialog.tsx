"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { overrideLecImplementation } from "@/lib/actions/lec";

export function LecOverrideDialog({
  teamId,
  lecPhaseId,
  phaseName,
  isCompleted,
  hasExisting,
}: {
  teamId: string;
  lecPhaseId: string;
  phaseName: string;
  isCompleted: boolean;
  hasExisting: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  async function handleToggle(nextCompleted: boolean) {
    if (hasExisting && !reason.trim()) {
      toast.error("A reason is required to overwrite this entry.");
      return;
    }
    setIsPending(true);
    try {
      await overrideLecImplementation(teamId, lecPhaseId, nextCompleted, reason);
      toast.success(`${phaseName} updated`);
      setOpen(false);
      setReason("");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger>
        <Button variant="ghost" size="sm">
          Override
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{phaseName}</DialogTitle>
          <DialogDescription>
            Currently marked {isCompleted ? "completed" : "not completed"} by the Team Leader.
          </DialogDescription>
        </DialogHeader>
        {hasExisting && (
          <div className="space-y-2">
            <Label>Reason for override</Label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why are you changing what the Team Leader entered?"
            />
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            disabled={isPending}
            onClick={() => handleToggle(!isCompleted)}
          >
            {isPending ? "Saving..." : isCompleted ? "Mark not completed" : "Mark completed"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
