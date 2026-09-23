"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { claimPdpSlot } from "@/lib/actions/pdp-tribes";

export function ClaimSlotButton({
  subcategoryId,
  myEnrollmentId,
  full,
  enrolledElsewhere = false,
}: {
  subcategoryId: string;
  myEnrollmentId: string | null;
  full: boolean;
  enrolledElsewhere?: boolean;
}) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  if (myEnrollmentId) {
    return (
      <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/pdp-tribes/${subcategoryId}`} />}>
        View my progress
      </Button>
    );
  }

  if (enrolledElsewhere) {
    return (
      <Button size="sm" disabled>
        Already enrolled elsewhere
      </Button>
    );
  }

  async function handleClaim() {
    setIsPending(true);
    try {
      await claimPdpSlot(subcategoryId);
      toast.success("You're enrolled!");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to claim a slot");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button size="sm" onClick={handleClaim} disabled={isPending || full}>
      {isPending ? "Claiming..." : full ? "No slots left" : "Claim a slot"}
    </Button>
  );
}
