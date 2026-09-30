"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { setStandingsPublic } from "@/lib/actions/rewards";

export function StandingsToggle({ isPublic }: { isPublic: boolean }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleChange(next: boolean) {
    setIsPending(true);
    try {
      await setStandingsPublic(next);
      toast.success(next ? "Standings are now public" : "Standings are hidden from the public pages");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <label className="flex items-center gap-2 text-sm font-medium">
      <Switch checked={isPublic} onCheckedChange={handleChange} disabled={isPending} />
      Make standings public
    </label>
  );
}
