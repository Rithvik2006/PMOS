"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { setExcludedFromGrowth, setMemberExcludedFromGrowth } from "@/lib/actions/users";

// Marks a test / out-of-entity account so it's left out of the membership
// growth chart and breakdown. kind "member" is a roster JM with no login.
export function ExcludeFromGrowthButton({
  id,
  fullName,
  excluded,
  kind = "user",
}: {
  id: string;
  fullName: string;
  excluded: boolean;
  kind?: "user" | "member";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function toggle() {
    setBusy(true);
    try {
      await (kind === "member" ? setMemberExcludedFromGrowth : setExcludedFromGrowth)(id, !excluded);
      toast.success(excluded ? `${fullName} counts in membership growth again` : `${fullName} left out of membership growth`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={busy}
      onClick={toggle}
      title={excluded ? "Include in membership growth" : "Leave out of membership growth (e.g. a test account)"}
    >
      {excluded ? "Count" : "Don't count"}
    </Button>
  );
}
