"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { deleteAuditCycle } from "@/lib/actions/audit";

export function DeleteAuditCycleDialog({ cycleId, cycleName }: { cycleId: string; cycleName: string }) {
  const [open, setOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const router = useRouter();

  async function handleDelete() {
    setIsDeleting(true);
    try {
      await deleteAuditCycle(cycleId);
      toast.success(`"${cycleName}" deleted`);
      router.push("/audits");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete audit cycle");
      setIsDeleting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="destructive" />}>Delete cycle</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete "{cycleName}"?</DialogTitle>
          <DialogDescription>
            This permanently deletes the cycle and everything in it — required modules, custom questions,
            every Senior Manager's submissions and review results, resources, uploaded files, and relaxations.
            This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="destructive" onClick={handleDelete} disabled={isDeleting}>
            {isDeleting ? "Deleting..." : "Delete permanently"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
