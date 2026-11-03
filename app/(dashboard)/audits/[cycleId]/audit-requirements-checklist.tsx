"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { AUDIT_MODULE_KEYS, AUDIT_MODULE_LABELS, type AuditModuleKey } from "@/lib/audit-modules";
import { ENGAGEMENT_TYPES } from "@/lib/validation/engagement";
import {
  addAuditRequirement,
  removeAuditRequirement,
  updateAuditRequirementEngagementTypes,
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

// Which engagement types a Team Leader must have logged this cycle for the
// Engagement requirement to count (none picked = any engagement counts).
// Each toggle saves straight away.
function EngagementTypesField({
  cycleId,
  requirement,
  canManage,
}: {
  cycleId: string;
  requirement: Tables<"audit_requirements">;
  canManage: boolean;
}) {
  const router = useRouter();
  const saved = requirement.required_engagement_types ?? [];
  const [selected, setSelected] = useState<string[]>(saved);
  const [isSaving, setIsSaving] = useState(false);

  async function toggle(type: (typeof ENGAGEMENT_TYPES)[number]) {
    const next = selected.includes(type) ? selected.filter((t) => t !== type) : [...selected, type];
    const previous = selected;
    setSelected(next);
    setIsSaving(true);
    try {
      await updateAuditRequirementEngagementTypes({
        id: requirement.id,
        audit_cycle_id: cycleId,
        types: next,
      });
      router.refresh();
    } catch (e) {
      setSelected(previous);
      toast.error(e instanceof Error ? e.message : "Failed to save engagement types");
    } finally {
      setIsSaving(false);
    }
  }

  if (!canManage) {
    return saved.length > 0 ? (
      <p className="text-muted-foreground pl-6 text-xs">Compulsory engagements: {saved.join(", ")}</p>
    ) : null;
  }

  return (
    <div className="space-y-1.5 pl-6">
      <p className="text-muted-foreground text-xs">
        Compulsory engagement types — each one picked must be logged at least once after the previous audit&apos;s submission deadline and by this one&apos;s. Leave
        empty to accept any engagement.
      </p>
      <div className="flex flex-wrap gap-1.5">
        {ENGAGEMENT_TYPES.map((type) => {
          const on = selected.includes(type);
          return (
            <button
              key={type}
              type="button"
              disabled={isSaving}
              aria-pressed={on}
              onClick={() => toggle(type)}
              className={
                on
                  ? "bg-primary text-primary-foreground rounded-md border border-transparent px-2 py-0.5 text-xs"
                  : "hover:bg-accent text-muted-foreground rounded-md border px-2 py-0.5 text-xs"
              }
            >
              {type}
            </button>
          );
        })}
      </div>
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
            {requirement && key === "engagement" && (
              <EngagementTypesField cycleId={cycleId} requirement={requirement} canManage={canManage} />
            )}
          </div>
        );
      })}
    </div>
  );
}
