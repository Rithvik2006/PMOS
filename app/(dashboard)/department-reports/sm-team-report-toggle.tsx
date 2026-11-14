"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { setSmTeamReportEnabled } from "@/lib/actions/reports";

// Org-wide switch for Senior Managers downloading their own team's report
// from My Team. Off: only org managers can get reports.
export function SmTeamReportToggle({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleChange(next: boolean) {
    setIsPending(true);
    try {
      await setSmTeamReportEnabled(next);
      toast.success(next ? "Senior Managers can now download their team's report" : "Senior Managers can no longer download their team's report");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update the setting");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <label className="flex items-start gap-3 text-sm">
      <Switch checked={enabled} onCheckedChange={handleChange} disabled={isPending} className="mt-0.5" />
      <span>
        <span className="font-medium">Let Senior Managers download their own team&apos;s report</span>
        <span className="text-muted-foreground block text-xs">
          {enabled
            ? "On: each Senior Manager sees Download PDF and Download PPT for their own team on My Team."
            : "Off: only Administrators, the LCP, PM Managers and the People Management VP can download reports."}
        </span>
      </span>
    </label>
  );
}
