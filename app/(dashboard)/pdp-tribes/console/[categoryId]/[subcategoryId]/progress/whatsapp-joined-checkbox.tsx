"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { setPdpEnrollmentWhatsappJoined } from "@/lib/actions/pdp-tribes";

export function WhatsappJoinedCheckbox({
  enrollmentId,
  initialJoined,
  jmName,
}: {
  enrollmentId: string;
  initialJoined: boolean;
  jmName: string;
}) {
  const router = useRouter();
  const [joined, setJoined] = useState(initialJoined);
  const [isPending, setIsPending] = useState(false);

  async function handleChange(next: boolean) {
    setJoined(next);
    setIsPending(true);
    try {
      await setPdpEnrollmentWhatsappJoined(enrollmentId, next);
      router.refresh();
    } catch (e) {
      setJoined(!next);
      toast.error(e instanceof Error ? e.message : "Failed to update");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Checkbox
      checked={joined}
      disabled={isPending}
      onCheckedChange={(v) => handleChange(v === true)}
      aria-label={`${jmName} is in the WhatsApp group`}
    />
  );
}
