"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { AUDIT_MODULE_KEYS, AUDIT_MODULE_LABELS, type AuditModuleKey } from "@/lib/audit-modules";
import {
  addAuditRequirement,
  removeAuditRequirement,
  updateAuditRequirementInstructions,
} from "@/lib/actions/audit";
import type { Tables } from "@/lib/types/database.types";

function InstructionsField({
  cycleId,
  requirement,
  canManage,
}: {
  cycleId: string;
  requirement: Tables<"audit_requirements">;
  canManage: boolean;
}) {
  const [value, setValue] = useState(requirement.instructions ?? "");
  const [isSaving, setIsSaving] = useState(false);

  async function handleBlur() {
    if (value === (requirement.instructions ?? "")) return;
    setIsSaving(true);
    try {
      await updateAuditRequirementInstructions({
        id: requirement.id,
        audit_cycle_id: cycleId,
        instructions: value,
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save instructions");
    } finally {
      setIsSaving(false);
    }
  }

  if (!canManage) {
    return requirement.instructions ? (
      <p className="text-muted-foreground pl-6 text-xs">{requirement.instructions}</p>
    ) : null;
  }

  return (
    <div className="pl-6">
      <Textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={handleBlur}
        placeholder="Optional — what exactly is needed for this module (not required)"
        disabled={isSaving}
        className="text-xs"
      />
    </div>
  );
}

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
          await addAuditRequirement({ audit_cycle_id: cycleId, module_key: key, instructions: "" });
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
        const requirement = byModule.get(key);
        const checked = !!requirement;
        return (
          <div key={key} className="space-y-1.5 rounded-md border p-3 text-sm has-[[data-disabled]]:opacity-60">
            <label className="flex items-center gap-2">
              <Checkbox
                checked={checked}
                disabled={!canManage || (isPending && pendingKey === key)}
                onCheckedChange={(v) => toggle(key, !!v)}
              />
              {AUDIT_MODULE_LABELS[key]}
            </label>
            {requirement && (
              <InstructionsField cycleId={cycleId} requirement={requirement} canManage={canManage} />
            )}
          </div>
        );
      })}
    </div>
  );
}
