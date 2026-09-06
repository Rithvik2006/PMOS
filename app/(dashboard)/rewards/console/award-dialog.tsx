"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { awardPoints } from "@/lib/actions/rewards";
import { uploadRewardPhotoFile } from "@/lib/storage";
import { currentPeriod, formatPeriod } from "@/lib/period";

type Subject = { id: string; full_name: string };
type Task = { id: string; name: string; points_value: number; category_name: string | null };

// One row of the award form — either a catalog task (taskId set) or a
// manual amount (taskId null, picked via the same dropdown's "Manual
// amount" entry). `detail` is required on every row — e.g. a task named
// "OC/CC Applied" needs the awarder to say which OC/CC, and a second task
// added to the same submission needs its own reason too.
type ItemRow = {
  key: string;
  taskId: string | null;
  isManual: boolean;
  quantity: string;
  manualPoints: string;
  detail: string;
};

function newRow(key: string): ItemRow {
  return { key, taskId: null, isManual: false, quantity: "1", manualPoints: "", detail: "" };
}

function rowPoints(row: ItemRow, tasks: Task[]): number {
  if (row.isManual) return Number(row.manualPoints) || 0;
  const task = tasks.find((t) => t.id === row.taskId);
  if (!task) return 0;
  return Math.round(task.points_value * (Number(row.quantity) || 1));
}

// Groups tasks by category for the dropdown — tasks with no category land
// in a trailing "Other" group. Order follows the order tasks were passed
// in (already alphabetical by name from the console page's query).
function groupByCategory(tasks: Task[]): { category: string; tasks: Task[] }[] {
  const groups = new Map<string, Task[]>();
  for (const t of tasks) {
    const key = t.category_name ?? "Other";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(t);
  }
  const entries = [...groups.entries()];
  entries.sort((a, b) => (a[0] === "Other" ? 1 : b[0] === "Other" ? -1 : a[0].localeCompare(b[0])));
  return entries.map(([category, tasks]) => ({ category, tasks }));
}

function TaskRow({
  row,
  tasks,
  onChange,
  onRemove,
  canRemove,
}: {
  row: ItemRow;
  tasks: Task[];
  onChange: (next: ItemRow) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const selectedTask = row.taskId ? tasks.find((t) => t.id === row.taskId) : undefined;
  const groups = groupByCategory(tasks);
  const selectValue = row.isManual ? "__manual" : (row.taskId ?? "");

  return (
    <div className="space-y-1.5 rounded-md border p-3">
      <div className="flex items-start gap-2">
        <div className="flex-1 space-y-1.5">
          <Select
            value={selectValue}
            onValueChange={(v) => {
              if (!v) return;
              if (v === "__manual") onChange({ ...row, taskId: null, isManual: true });
              else onChange({ ...row, taskId: v, isManual: false });
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select a task">
                {(value: string | null) =>
                  value === "__manual" ? "Manual amount" : (tasks.find((t) => t.id === value)?.name ?? "Select a task")
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__manual">Manual amount</SelectItem>
              {groups.map((g) => (
                <SelectGroup key={g.category}>
                  <SelectLabel>{g.category}</SelectLabel>
                  {g.tasks.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name} ({t.points_value} pts)
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button variant="ghost" size="sm" onClick={onRemove} disabled={!canRemove}>
          ✕
        </Button>
      </div>

      {row.isManual && (
        <Input
          type="number"
          placeholder="Points"
          value={row.manualPoints}
          onChange={(e) => onChange({ ...row, manualPoints: e.target.value })}
        />
      )}

      {(row.taskId || row.isManual) && (
        <Input
          placeholder="What / why? (e.g. which OC/CC)"
          value={row.detail}
          onChange={(e) => onChange({ ...row, detail: e.target.value })}
        />
      )}

      {row.taskId && (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange({ ...row, quantity: String(Math.max(0.1, (Number(row.quantity) || 1) - 1)) })}
          >
            −
          </Button>
          <Input
            type="number"
            step="0.5"
            min="0.1"
            className="w-20 text-center"
            value={row.quantity}
            onChange={(e) => onChange({ ...row, quantity: e.target.value })}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange({ ...row, quantity: String((Number(row.quantity) || 1) + 1) })}
          >
            +
          </Button>
          <p className="text-muted-foreground text-xs">
            {selectedTask?.points_value} × {row.quantity || 1} = {rowPoints(row, tasks)} points
          </p>
        </div>
      )}
    </div>
  );
}

export function AwardPointsDialog({
  subjectType,
  subjects,
  tasks,
  pathAnchor,
}: {
  // "jm" for a Senior Manager awarding their own team; "sm" for an org
  // manager awarding any Senior Manager — fixed per viewer, not a choice.
  subjectType: "jm" | "sm";
  subjects: Subject[];
  // Every active task across every category — a task from any category can
  // be awarded to a member of any department, so nothing here is filtered.
  tasks: Task[];
  // Storage path anchor for the event photo — the SM's own team id, or any
  // reachable team id for an org manager (RLS bypasses the check for them).
  pathAnchor: string;
}) {
  const idBase = useId();
  const [open, setOpen] = useState(false);
  const [subjectId, setSubjectId] = useState("");
  const [subtractMode, setSubtractMode] = useState(false);
  const [items, setItems] = useState<ItemRow[]>([newRow(`${idBase}-0`)]);
  const [period, setPeriod] = useState(currentPeriod());
  const [photoPath, setPhotoPath] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  const label = subjectType === "jm" ? "Junior Manager" : "Senior Manager";
  const rawTotal = items.reduce((sum, row) => sum + rowPoints(row, tasks), 0);
  const total = subtractMode ? -rawTotal : rawTotal;

  function reset() {
    setSubjectId("");
    setSubtractMode(false);
    setItems([newRow(`${idBase}-0`)]);
    setPeriod(currentPeriod());
    setPhotoPath("");
  }

  function updateItem(key: string, next: ItemRow) {
    setItems((prev) => prev.map((r) => (r.key === key ? next : r)));
  }
  function addItem() {
    setItems((prev) => [...prev, newRow(`${idBase}-${prev.length}-${Date.now()}`)]);
  }
  function removeItem(key: string) {
    setItems((prev) => prev.filter((r) => r.key !== key));
  }

  async function handlePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsUploading(true);
    try {
      setPhotoPath(await uploadRewardPhotoFile(pathAnchor, file));
      toast.success("Photo uploaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to upload photo");
    } finally {
      setIsUploading(false);
    }
  }

  async function handleSubmit() {
    if (!subjectId) {
      toast.error(`Select a ${label}`);
      return;
    }
    const validItems = items.filter((r) => r.taskId || (r.isManual && r.manualPoints !== ""));
    if (validItems.length === 0) {
      toast.error("Add at least one task");
      return;
    }
    if (validItems.some((r) => !r.detail.trim())) {
      toast.error("Say what/why for every task");
      return;
    }
    setIsPending(true);
    try {
      await awardPoints({
        subject_type: subjectType,
        team_member_id: subjectType === "jm" ? subjectId : undefined,
        user_id: subjectType === "sm" ? subjectId : undefined,
        subtract_mode: subtractMode,
        items: validItems.map((r) => ({
          task_id: r.taskId,
          quantity: r.taskId ? Number(r.quantity) || 1 : 1,
          manual_points: r.isManual ? Number(r.manualPoints) : undefined,
          detail: r.detail.trim(),
        })),
        photo_path: photoPath,
        period,
      });
      toast.success(subtractMode ? "Points removed" : "Points awarded");
      setOpen(false);
      reset();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to award points");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger render={<Button />}>Award points</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Award points</DialogTitle>
          <DialogDescription>
            {subjectType === "jm"
              ? "For one of your Junior Managers — this needs approval before it counts."
              : "For any Senior Manager — no approval needed."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Checkbox checked={subtractMode} onCheckedChange={(v) => setSubtractMode(!!v)} />
            <label className="text-sm font-medium">Subtract mode (remove points instead of awarding)</label>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium">{label}</label>
            <Select value={subjectId} onValueChange={(v) => v && setSubjectId(v)}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder={`Select a ${label.toLowerCase()}`}>
                  {(value: string | null) => subjects.find((s) => s.id === value)?.full_name ?? `Select a ${label.toLowerCase()}`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {subjects.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Tasks</label>
            {items.map((row) => (
              <TaskRow
                key={row.key}
                row={row}
                tasks={tasks}
                onChange={(next) => updateItem(row.key, next)}
                onRemove={() => removeItem(row.key)}
                canRemove={items.length > 1}
              />
            ))}
            <Button variant="outline" size="sm" onClick={addItem}>
              + Add another task
            </Button>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium">Month</label>
            <Input
              type="month"
              value={period.slice(0, 7)}
              onChange={(e) => setPeriod(`${e.target.value}-01`)}
            />
            <p className="text-muted-foreground text-xs">{formatPeriod(period)}</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium">Event photo (optional)</label>
            <Input type="file" accept="image/*" onChange={handlePhoto} disabled={isUploading} />
            {isUploading && <p className="text-muted-foreground text-xs">Uploading…</p>}
            {photoPath && !isUploading && <p className="text-success text-xs">Uploaded ✓</p>}
          </div>

          <div className="flex items-center justify-between rounded-md border p-3">
            <span className="text-sm font-medium">Total</span>
            <span className={total < 0 ? "text-destructive font-semibold" : "text-success font-semibold"}>
              {total >= 0 ? "+" : ""}
              {total}
            </span>
          </div>

          <DialogFooter>
            <Button onClick={handleSubmit} disabled={isPending}>
              {isPending ? "Saving..." : subtractMode ? `Remove ${Math.abs(total)} points` : `Award ${total} points`}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
