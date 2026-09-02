"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { AUDIT_MODULE_LABELS, isCycleExemption, type AuditModuleKey } from "@/lib/audit-modules";
import { addAuditExemption, removeAuditExemption } from "@/lib/actions/audit-exemptions";
import type { Tables } from "@/lib/types/database.types";

type Target = { type: "module"; key: string } | { type: "question"; id: string } | { type: "cycle" };

const CYCLE_KEY = "cycle";

function targetKey(t: Target) {
  if (t.type === "cycle") return CYCLE_KEY;
  return t.type === "module" ? `module:${t.key}` : `question:${t.id}`;
}

export function ExemptionDialog({
  cycleId,
  teamLeaderId,
  teamLeaderName,
  moduleKeys,
  questions,
  existingExemptions,
}: {
  cycleId: string;
  teamLeaderId: string;
  teamLeaderName: string;
  moduleKeys: AuditModuleKey[];
  questions: Tables<"audit_questions">[];
  existingExemptions: Tables<"audit_exemptions">[];
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  const keyFor = (e: Tables<"audit_exemptions">) =>
    isCycleExemption(e) ? CYCLE_KEY : e.module_key ? `module:${e.module_key}` : `question:${e.question_id}`;

  const initialChecked = new Set(existingExemptions.map(keyFor));
  const [checked, setChecked] = useState<Set<string>>(initialChecked);

  const existingByKey = new Map(existingExemptions.map((e) => [keyFor(e), e]));
  const cycleExempt = checked.has(CYCLE_KEY);

  const questionsBySection = new Map<string, Tables<"audit_questions">[]>();
  for (const q of questions) {
    const key = q.section_title ?? "";
    questionsBySection.set(key, [...(questionsBySection.get(key) ?? []), q]);
  }

  function toggle(t: Target) {
    const key = targetKey(t);
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function handleSave() {
    setIsPending(true);
    try {
      const toAdd: Target[] = [];
      for (const key of checked) {
        if (!existingByKey.has(key)) {
          if (key === CYCLE_KEY) {
            toAdd.push({ type: "cycle" });
            continue;
          }
          const [type, value] = key.split(":");
          toAdd.push(type === "module" ? { type: "module", key: value } : { type: "question", id: value });
        }
      }
      const toRemove: string[] = [];
      for (const [key, exemption] of existingByKey) {
        if (!checked.has(key)) toRemove.push(exemption.id);
      }

      await Promise.all([
        ...toAdd.map((t) =>
          addAuditExemption({
            audit_cycle_id: cycleId,
            team_leader_id: teamLeaderId,
            module_key: t.type === "module" ? t.key : null,
            question_id: t.type === "question" ? t.id : null,
            // "cycle" leaves both null, meaning relaxed from the whole audit.
            reason: reason || "",
          }),
        ),
        ...toRemove.map((id) => removeAuditExemption(id, cycleId)),
      ]);

      toast.success(`Relaxations updated for ${teamLeaderName}`);
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update relaxations");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Relax...</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Relax requirements for {teamLeaderName}</DialogTitle>
          <DialogDescription>
            Check any modules or custom questions this person doesn't need to complete for this cycle. They'll be
            able to submit without them.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <Checkbox checked={cycleExempt} onCheckedChange={() => toggle({ type: "cycle" })} />
              Relax from this entire audit cycle
            </label>
            <p className="text-muted-foreground mt-1 pl-6 text-xs">
              They won&apos;t need to submit anything and won&apos;t receive a pass/fail for this cycle at all —
              overrides any module/question selections below.
            </p>
          </div>
          <div className={cycleExempt ? "space-y-4 opacity-50" : "space-y-4"}>
            {moduleKeys.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Modules</p>
                <div className="space-y-1.5 rounded-md border p-3">
                  {moduleKeys.map((key) => (
                    <label key={key} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={checked.has(`module:${key}`)}
                        onCheckedChange={() => toggle({ type: "module", key })}
                        disabled={cycleExempt}
                      />
                      {AUDIT_MODULE_LABELS[key]}
                    </label>
                  ))}
                </div>
              </div>
            )}
            {questions.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Custom questions</p>
                <div className="space-y-3 rounded-md border p-3">
                  {[...questionsBySection.entries()]
                    .sort(([a], [b]) => (a === "" ? -1 : b === "" ? 1 : 0))
                    .map(([sectionTitle, sectionQuestions]) => (
                      <div key={sectionTitle || "__ungrouped"} className="space-y-1.5">
                        {sectionTitle && <p className="text-muted-foreground text-xs font-medium">{sectionTitle}</p>}
                        {sectionQuestions.map((q) => (
                          <label key={q.id} className="flex items-center gap-2 text-sm">
                            <Checkbox
                              checked={checked.has(`question:${q.id}`)}
                              onCheckedChange={() => toggle({ type: "question", id: q.id })}
                              disabled={cycleExempt}
                            />
                            {q.question_text}
                          </label>
                        ))}
                      </div>
                    ))}
                </div>
              </div>
            )}
            {moduleKeys.length === 0 && questions.length === 0 && (
              <p className="text-muted-foreground text-sm">No modules or custom questions configured for this cycle.</p>
            )}
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Reason (optional, applies to newly checked items)</label>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <DialogFooter>
            <Button onClick={handleSave} disabled={isPending}>
              {isPending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
