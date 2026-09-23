"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { setPdpSlotClaimingEnabled } from "@/lib/actions/pdp-tribes";

export function SlotClaimingToggle({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleChange(next: boolean) {
    setIsPending(true);
    try {
      await setPdpSlotClaimingEnabled(next);
      toast.success(next ? "Junior Managers can now claim slots" : "Slot claiming turned off");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update slot claiming");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <label className="flex items-center gap-2 text-sm font-medium">
      <Switch checked={enabled} onCheckedChange={handleChange} disabled={isPending} />
      Slot claiming
    </label>
  );
}
