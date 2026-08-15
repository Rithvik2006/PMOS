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
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { removePersonalPdp } from "@/lib/actions/personal-pdp";

export function RemovePdpButton({ id, isOverride = false }: { id: string; isOverride?: boolean }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function doRemove(reason?: string) {
    setIsPending(true);
    try {
      await removePersonalPdp(id, reason);
      toast.success("PDP removed");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove PDP");
    } finally {
      setIsPending(false);
    }
  }

  if (!isOverride) {
    return (
      <Button variant="ghost" size="sm" onClick={() => doRemove()} disabled={isPending}>
        Remove
      </Button>
    );
  }

  return <RemoveWithReasonDialog isPending={isPending} onConfirm={doRemove} />;
}

function RemoveWithReasonDialog({
  isPending,
  onConfirm,
}: {
  isPending: boolean;
  onConfirm: (reason: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger>
        <Button variant="ghost" size="sm">
          Remove
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remove this PDP?</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Label>Reason for override</Label>
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why are you removing what the Team Leader entered?"
          />
        </div>
        <DialogFooter>
          <Button
            variant="destructive"
            disabled={isPending || !reason.trim()}
            onClick={() => {
              onConfirm(reason);
              setOpen(false);
            }}
          >
            {isPending ? "Removing..." : "Remove"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
