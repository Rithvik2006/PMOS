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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { reassignHierarchy } from "@/lib/actions/hierarchy";
import type { Tables } from "@/lib/types/database.types";
import type { VicePresidentOption } from "../users/vp-option";

export function AssignHierarchyDialog({
  seniorManager,
  vicePresidents,
  currentReportsToId,
}: {
  seniorManager: Tables<"users">;
  vicePresidents: VicePresidentOption[];
  currentReportsToId: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [reportsToId, setReportsToId] = useState<string | undefined>(
    currentReportsToId ?? undefined,
  );
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  const eligibleVps = vicePresidents.filter(
    (vp) => !!seniorManager.department_id && vp.departmentIds.includes(seniorManager.department_id),
  );

  async function handleSave() {
    if (!seniorManager.department_id || !reportsToId) return;
    setIsPending(true);
    try {
      await reassignHierarchy({
        userId: seniorManager.id,
        reportsToId,
        departmentId: seniorManager.department_id,
      });
      toast.success(`${seniorManager.full_name} assigned`);
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to assign hierarchy");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>
          {currentReportsToId ? "Reassign" : "Assign VP"}
        </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign {seniorManager.full_name} to a Vice President</DialogTitle>
          <DialogDescription>
            Only Vice Presidents within {seniorManager.full_name}&apos;s department are eligible.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label>Vice President</Label>
          <Select
            value={reportsToId}
            onValueChange={(value) => setReportsToId(value ?? undefined)}
          >
            <SelectTrigger className="w-full">
              <SelectValue
                placeholder={eligibleVps.length === 0 ? "No VP in this department yet" : "Select VP"}
              >
                {(value: string | null) =>
                  eligibleVps.find((vp) => vp.id === value)?.full_name ?? "Select VP"
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {eligibleVps.map((vp) => (
                <SelectItem key={vp.id} value={vp.id}>
                  {vp.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button onClick={handleSave} disabled={isPending || !reportsToId}>
            {isPending ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
