"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { setAuditCycleStatus } from "@/lib/actions/audit";
import type { Database } from "@/lib/types/database.types";

type Status = Database["public"]["Enums"]["audit_cycle_status_enum"];

export function AuditCycleStatusButtons({ cycleId, status }: { cycleId: string; status: Status }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function transition(next: Status) {
    setIsPending(true);
    try {
      await setAuditCycleStatus(cycleId, next);
      toast.success(`Cycle ${next === "active" ? "activated" : "closed"}`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update cycle");
    } finally {
      setIsPending(false);
    }
  }

  if (status === "draft") {
    return (
      <Button onClick={() => transition("active")} disabled={isPending}>
        Activate cycle
      </Button>
    );
  }
  if (status === "active") {
    return (
      <Button variant="outline" onClick={() => transition("closed")} disabled={isPending}>
        Close cycle
      </Button>
    );
  }
  return null;
}
