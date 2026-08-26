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
import { setDeadlineExtension, removeDeadlineExtension } from "@/lib/actions/audit-deadline-extensions";
import { istInputToISOString, isoToISTInputValue } from "@/lib/date";
import type { Tables } from "@/lib/types/database.types";

export function ExtendDeadlineDialog({
  cycleId,
  teamLeaderId,
  teamLeaderName,
  cycleDeadline,
  existingExtension,
}: {
  cycleId: string;
  teamLeaderId: string;
  teamLeaderName: string;
  cycleDeadline: string;
  existingExtension: Tables<"audit_deadline_extensions"> | null;
}) {
  const [open, setOpen] = useState(false);
  const [newDeadline, setNewDeadline] = useState(
    isoToISTInputValue(existingExtension?.extended_deadline ?? cycleDeadline),
  );
  const [reason, setReason] = useState(existingExtension?.reason ?? "");
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  async function handleSave() {
    setIsPending(true);
    try {
      await setDeadlineExtension({
        audit_cycle_id: cycleId,
        team_leader_id: teamLeaderId,
        extended_deadline: istInputToISOString(newDeadline),
        reason: reason || "",
      });
      toast.success(`Deadline extended for ${teamLeaderName}`);
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to extend deadline");
    } finally {
      setIsPending(false);
    }
  }

  async function handleRemove() {
    if (!existingExtension) return;
    setIsPending(true);
    try {
      await removeDeadlineExtension(existingExtension.id, cycleId);
      toast.success(`Extension removed for ${teamLeaderName}`);
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove extension");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>
        {existingExtension ? "Edit extension" : "Extend deadline"}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Extend deadline for {teamLeaderName}</DialogTitle>
          <DialogDescription>
            Gives just this person extra time to submit past the cycle&apos;s regular deadline. Everyone else is
            unaffected.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">New deadline (IST)</label>
            <Input
              type="datetime-local"
              value={newDeadline}
              onChange={(e) => setNewDeadline(e.target.value)}
            />
          </div>
          <Textarea
            placeholder="Reason (optional)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <DialogFooter className="flex-col gap-2 sm:flex-col sm:items-stretch">
            <Button onClick={handleSave} disabled={isPending}>
              {isPending ? "Saving..." : "Save"}
            </Button>
            {existingExtension && (
              <Button variant="outline" onClick={handleRemove} disabled={isPending}>
                Remove extension
              </Button>
            )}
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
