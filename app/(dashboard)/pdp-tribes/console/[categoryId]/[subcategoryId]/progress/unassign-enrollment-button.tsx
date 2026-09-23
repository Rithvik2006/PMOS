"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { unassignPdpEnrollment } from "@/lib/actions/pdp-tribes";

export function UnassignEnrollmentButton({ enrollmentId, jmName }: { enrollmentId: string; jmName: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    if (!window.confirm(`Unassign ${jmName} from this slot? They'll be able to claim a different one afterward.`)) return;
    setIsPending(true);
    try {
      await unassignPdpEnrollment(enrollmentId);
      toast.success("Junior Manager unassigned");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to unassign");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button size="sm" variant="destructive" onClick={handleClick} disabled={isPending}>
      {isPending ? "Unassigning..." : "Unassign"}
    </Button>
  );
}
