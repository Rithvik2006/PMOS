"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  awardSmPoints,
  createSmPointRule,
  deleteSmPointEntry,
  deleteSmPointRule,
  setSmPointRuleActive,
  updateSmPointRule,
} from "@/lib/actions/sm-points";

export type Rule = { id: string; name: string; points: number; is_active: boolean };
export type Member = { id: string; full_name: string };

const CUSTOM = "__custom__";
const today = () => new Date().toLocaleDateString("en-CA");
const fmt = (n: number) => (n > 0 ? `+${n}` : String(n));

export function PointsBadge({ points }: { points: number }) {
  return (
    <span className={points > 0 ? "font-medium text-emerald-600" : points < 0 ? "font-medium text-red-600" : ""}>
      {fmt(points)}
    </span>
  );
}

export function AwardPointsDialog({
  members,
  rules,
  preselectedMemberId,
  triggerLabel,
}: {
  members: Member[];
  rules: Rule[];
  preselectedMemberId?: string;
  triggerLabel?: string;
}) {
  const router = useRouter();
  const activeRules = rules.filter((r) => r.is_active);
  const [open, setOpen] = useState(false);
  const [ruleId, setRuleId] = useState(activeRules[0]?.id ?? CUSTOM);
  const [label, setLabel] = useState("");
  const [points, setPoints] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(today());
  const [selected, setSelected] = useState<string[]>(preselectedMemberId ? [preselectedMemberId] : []);
  const [busy, setBusy] = useState(false);

  const isCustom = ruleId === CUSTOM || !activeRules.some((r) => r.id === ruleId);
  const rule = activeRules.find((r) => r.id === ruleId);

  function toggle(id: string) {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  async function submit() {
    setBusy(true);
    try {
      await awardSmPoints({
        team_member_ids: selected,
        rule_id: isCustom ? null : ruleId,
        label: isCustom ? label : undefined,
        points: isCustom ? points : undefined,
        note,
        awarded_on: date,
      });
      toast.success("Points saved");
      setOpen(false);
      setNote("");
      setLabel("");
      setPoints("");
      setSelected(preselectedMemberId ? [preselectedMemberId] : []);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save points");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant={triggerLabel ? "outline" : "default"} />}>
        {triggerLabel ?? "Give / deduct points"}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Give or deduct points</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Reason</label>
            <Select value={isCustom ? CUSTOM : ruleId} onValueChange={(v) => v && setRuleId(v)}>
              <SelectTrigger className="w-full">
                <SelectValue>
                  {(v: string | null) =>
                    !v || v === CUSTOM ? "One-off (custom)" : (activeRules.find((r) => r.id === v)?.name ?? "")
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {activeRules.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.name} ({fmt(r.points)})
                  </SelectItem>
                ))}
                <SelectItem value={CUSTOM}>One-off (custom)</SelectItem>
              </SelectContent>
            </Select>
            {rule && (
              <p className="text-muted-foreground text-xs">
                Each selected person gets <PointsBadge points={rule.points} /> points.
              </p>
            )}
          </div>

          {isCustom && (
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 space-y-1">
                <label className="text-sm font-medium">Label</label>
                <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Helped a teammate" />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Points</label>
                <Input type="number" value={points} onChange={(e) => setPoints(e.target.value)} placeholder="-3 or 5" />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-sm font-medium">Date</label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">Note (optional)</label>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">Junior Managers</label>
              <button
                type="button"
                className="text-primary text-xs hover:underline"
                onClick={() => setSelected(selected.length === members.length ? [] : members.map((m) => m.id))}
              >
                {selected.length === members.length ? "Clear" : "Select all"}
              </button>
            </div>
            <div className="max-h-48 space-y-1 overflow-y-auto rounded-md border p-2">
              {members.map((m) => (
                <label key={m.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={selected.includes(m.id)} onChange={() => toggle(m.id)} />
                  {m.full_name}
                </label>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={busy || selected.length === 0}>
            {busy ? "Saving..." : `Save for ${selected.length} ${selected.length === 1 ? "person" : "people"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RuleDialog({ rule }: { rule?: Rule }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(rule?.name ?? "");
  const [points, setPoints] = useState(rule ? String(rule.points) : "");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      if (rule) await updateSmPointRule(rule.id, { name, points });
      else await createSmPointRule({ name, points });
      toast.success(rule ? "Rule updated" : "Rule added");
      setOpen(false);
      if (!rule) {
        setName("");
        setPoints("");
      }
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save rule");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant={rule ? "ghost" : "default"} />}>
        {rule ? "Edit" : "Add rule"}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{rule ? "Edit rule" : "New points rule"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-sm font-medium">What is it for?</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Completed weekly task" />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium">Points</label>
            <Input
              type="number"
              value={points}
              onChange={(e) => setPoints(e.target.value)}
              placeholder="+5 to reward, -2 to deduct"
            />
            <p className="text-muted-foreground text-xs">
              Use a negative number for a penalty, e.g. -2 for joining a meeting late.
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={busy}>
            {busy ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RuleRowActions({ rule }: { rule: Rule }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<void>, msg: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(msg);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex justify-end gap-1">
      <RuleDialog rule={rule} />
      <Button
        size="sm"
        variant="ghost"
        disabled={busy}
        onClick={() =>
          run(() => setSmPointRuleActive(rule.id, !rule.is_active), rule.is_active ? "Rule hidden" : "Rule shown")
        }
      >
        {rule.is_active ? "Hide" : "Show"}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={busy}
        onClick={() => {
          if (confirm(`Delete "${rule.name}"? Points already given stay as they are.`))
            run(() => deleteSmPointRule(rule.id), "Rule deleted");
        }}
      >
        Delete
      </Button>
    </div>
  );
}

export function DeleteEntryButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={busy}
      onClick={async () => {
        if (!confirm("Remove this entry? The person's total will change.")) return;
        setBusy(true);
        try {
          await deleteSmPointEntry(id);
          router.refresh();
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Failed to remove entry");
        } finally {
          setBusy(false);
        }
      }}
    >
      Remove
    </Button>
  );
}
