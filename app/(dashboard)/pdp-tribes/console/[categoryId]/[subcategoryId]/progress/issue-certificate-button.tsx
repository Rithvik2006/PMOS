"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { certifyPdpEnrollment } from "@/lib/actions/pdp-tribes";

export function IssueCertificateButton({ enrollmentId }: { enrollmentId: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    if (!window.confirm("Issue a certificate to this Junior Manager?")) return;
    setIsPending(true);
    try {
      await certifyPdpEnrollment(enrollmentId);
      toast.success("Certificate issued");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to issue certificate");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button size="sm" onClick={handleClick} disabled={isPending}>
      {isPending ? "Issuing..." : "Issue certificate"}
    </Button>
  );
}
