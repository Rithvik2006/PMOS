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
type Band = { points: number; label: string };
// A task is an RnR metric parameter, grouped by its metric tab. The console
// page hands every parameter at least one band (a parameter with none is
// given a single "Default" band worth its max_points).
type Task = { id: string; name: string; category_name: string | null; bands: Band[] };

function bandRangeLabel(task: Task): string {
  const pts = task.bands.map((b) => b.points);
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  return min === max ? `${max} pts` : `${min}–${max} pts`;
}

// One row of the award form — either a task (taskId set, bandIndex picks
// which of its point bands applies) or a manual amount (taskId null, picked
// via the same dropdown's "Manual amount" entry). `detail` is required on every row — e.g. a task named
// "OC/CC Applied" needs the awarder to say which OC/CC, and a second task
// added to the same submission needs its own reason too.
type ItemRow = {
  key: string;
  taskId: string | null;
  bandIndex: number;
  isManual: boolean;
  quantity: string;
  manualPoints: string;
  detail: string;
};

function newRow(key: string): ItemRow {
  return { key, taskId: null, bandIndex: 0, isManual: false, quantity: "1", manualPoints: "", detail: "" };
}

function rowPoints(row: ItemRow, tasks: Task[]): number {
  if (row.isManual) return Number(row.manualPoints) || 0;
  const task = tasks.find((t) => t.id === row.taskId);
  if (!task) return 0;
  return Math.round((task.bands[row.bandIndex]?.points ?? 0) * (Number(row.quantity) || 1));
}

// Groups tasks by metric tab for the dropdown (parameter names repeat across
// tabs, so the group label is what tells them apart). Order follows the order
// tasks were passed in (tab order, then parameter order, from the console
// page's query); tasks with no tab land in a trailing "Other" group.
function groupByCategory(tasks: Task[]): { category: string; tasks: Task[] }[] {
  const groups = new Map<string, Task[]>();
  for (const t of tasks) {
    const key = t.category_name ?? "Other";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(t);
  }
  const entries = [...groups.entries()];
  return entries.map(([category, tasks]) => ({ category, tasks }));
}

function TaskRow({
  row,
  tasks,
  onChange,
  onRemove,
  canRemove,
  allowManual,
}: {
  row: ItemRow;
  allowManual: boolean;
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
              if (v === "__manual") onChange({ ...row, taskId: null, bandIndex: 0, isManual: true });
              else onChange({ ...row, taskId: v, bandIndex: 0, isManual: false });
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
              {allowManual && <SelectItem value="__manual">Manual amount</SelectItem>}
              {groups.map((g) => (
                <SelectGroup key={g.category}>
                  <SelectLabel>{g.category}</SelectLabel>
                  {g.tasks.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name} ({bandRangeLabel(t)})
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

      {selectedTask && selectedTask.bands.length > 1 && (
        <Select
          value={String(row.bandIndex)}
          onValueChange={(v) => v !== null && onChange({ ...row, bandIndex: Number(v) })}
        >
          <SelectTrigger className="w-full">
            <SelectValue>
              {(value: string | null) => {
                const b = selectedTask.bands[Number(value)];
                return b ? `${b.label} (${b.points} pts)` : "Select a band";
              }}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {selectedTask.bands.map((b, i) => (
              <SelectItem key={i} value={String(i)}>
                {b.label} ({b.points} pts)
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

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
            {selectedTask?.bands[row.bandIndex]?.points ?? 0} × {row.quantity || 1} = {rowPoints(row, tasks)} points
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
  selfClaim = false,
}: {
  // "jm" for a Senior Manager awarding their own team; "sm" for an org
  // manager awarding any Senior Manager — fixed per viewer, not a choice.
  subjectType: "jm" | "sm";
  subjects: Subject[];
  // Every RnR metric parameter across every tab — any of them can be
  // awarded to a member of any department, so nothing here is filtered.
  tasks: Task[];
  // Storage path anchor for the event photo — the SM's own team id, or any
  // reachable team id for an org manager (RLS bypasses the check for them).
  pathAnchor: string;
  // A Senior Manager claiming points for themselves: `subjects` is just
  // them, pre-picked; tasks only, no subtracting; needs approval.
  selfClaim?: boolean;
}) {
  const idBase = useId();
  const [open, setOpen] = useState(false);
  const initialSubject = selfClaim ? (subjects[0]?.id ?? "") : "";
  const [subjectId, setSubjectId] = useState(initialSubject);
  const [subtractMode, setSubtractMode] = useState(false);
  const [items, setItems] = useState<ItemRow[]>([newRow(`${idBase}-0`)]);
  const [period, setPeriod] = useState(currentPeriod());
  const [photoPath, setPhotoPath] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  const label = subjectType === "jm" ? "Junior Manager" : "Senior Manager / PM Manager";
  const rawTotal = items.reduce((sum, row) => sum + rowPoints(row, tasks), 0);
  const total = subtractMode ? -rawTotal : rawTotal;

  function reset() {
    setSubjectId(initialSubject);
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
          metric_parameter_id: r.taskId,
          band_index: r.taskId ? r.bandIndex : undefined,
          quantity: r.taskId ? Number(r.quantity) || 1 : 1,
          manual_points: r.isManual ? Number(r.manualPoints) : undefined,
          detail: r.detail.trim(),
        })),
        photo_path: photoPath,
        period,
      });
      toast.success(selfClaim ? "Points claimed — waiting for approval" : subtractMode ? "Points removed" : "Points awarded");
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
      <DialogTrigger render={<Button variant={selfClaim ? "outline" : "default"} />}>
        {selfClaim ? "Claim my points" : "Award points"}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{selfClaim ? "Claim your points" : "Award points"}</DialogTitle>
          <DialogDescription>
            {selfClaim
              ? "For tasks you did yourself — an org manager approves it before it counts."
              : subjectType === "jm"
                ? "For one of your Junior Managers — this needs approval before it counts."
                : "For any Senior Manager or PM Manager — no approval needed."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {!selfClaim && (
            <div className="flex items-center gap-2">
              <Checkbox checked={subtractMode} onCheckedChange={(v) => setSubtractMode(!!v)} />
              <label className="text-sm font-medium">Subtract mode (remove points instead of awarding)</label>
            </div>
          )}

          {!selfClaim && (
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
          )}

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
                allowManual={subjectType !== "jm" && !selfClaim}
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
