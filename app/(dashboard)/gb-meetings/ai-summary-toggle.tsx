"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { setGbAiSummaryEnabled } from "@/lib/actions/gb-meetings";

// Org-wide switch for the AI summary of remarks. Off hides the AI summary
// on every report and stops anything being sent to the AI service.
export function AiSummaryToggle({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleChange(next: boolean) {
    setIsPending(true);
    try {
      await setGbAiSummaryEnabled(next);
      toast.success(next ? "AI summary turned on" : "AI summary turned off");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update the AI summary setting");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <label className="flex items-center gap-2 text-sm font-medium">
      <Switch checked={enabled} onCheckedChange={handleChange} disabled={isPending} />
      AI summary of remarks
    </label>
  );
}
