"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { AUDIT_MODULE_KEYS, AUDIT_MODULE_LABELS, type AuditModuleKey } from "@/lib/audit-modules";
import { addAuditRequirement, removeAuditRequirement } from "@/lib/actions/audit";
import type { Tables } from "@/lib/types/database.types";

export function AuditRequirementsChecklist({
  cycleId,
  requirements,
  canManage,
}: {
  cycleId: string;
  requirements: Tables<"audit_requirements">[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingKey, setPendingKey] = useState<AuditModuleKey | null>(null);

  const byModule = new Map(requirements.map((r) => [r.module_key, r]));

  function toggle(key: AuditModuleKey, checked: boolean) {
    setPendingKey(key);
    startTransition(async () => {
      try {
        if (checked) {
          await addAuditRequirement({ audit_cycle_id: cycleId, module_key: key });
        } else {
          const existing = byModule.get(key);
          if (existing) await removeAuditRequirement(existing.id, cycleId);
        }
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Failed to update requirement");
      } finally {
        setPendingKey(null);
      }
    });
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {AUDIT_MODULE_KEYS.map((key) => {
        const checked = byModule.has(key);
        return (
          <label
            key={key}
            className="flex items-center gap-2 rounded-md border p-3 text-sm has-[[data-disabled]]:opacity-60"
          >
            <Checkbox
              checked={checked}
              disabled={!canManage || (isPending && pendingKey === key)}
              onCheckedChange={(v) => toggle(key, !!v)}
            />
            {AUDIT_MODULE_LABELS[key]}
          </label>
        );
      })}
    </div>
  );
}
