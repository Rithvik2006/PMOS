"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  performanceParameterFormSchema,
  type PerformanceParameterFormValues,
  performanceRecordFormSchema,
  type PerformanceRecordFormValues,
} from "@/lib/validation/performance";
import {
  createTeamPerformanceParameter,
  removeTeamPerformanceParameter,
  upsertPerformanceRecord,
  addWeeklyTask,
  toggleWeeklyTask,
  removeWeeklyTask,
  saveWeekComment,
} from "@/lib/actions/performance";
import { OverrideReasonField } from "@/components/shared/override-reason-field";

export function AddCustomParameterDialog() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<PerformanceParameterFormValues>({
    resolver: zodResolver(performanceParameterFormSchema),
    defaultValues: { parameter_name: "" },
  });

  async function onSubmit(values: PerformanceParameterFormValues) {
    try {
      await createTeamPerformanceParameter(values);
      toast.success("Parameter added");
      setOpen(false);
      form.reset();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add parameter");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>Add custom parameter</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a custom performance parameter</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="parameter_name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Parameter name</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Adding..." : "Add"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

// Lets an SM remove a custom parameter they added — either just this
// month's target/achieved values (the parameter stays, usable again in a
// later month) or the parameter itself, which also removes every value
// ever recorded against it, in any month.
export function RemoveCustomParameterDialog({
  parameterId,
  parameterName,
  periodLabel,
  weekStartDates,
}: {
  parameterId: string;
  parameterName: string;
  periodLabel: string;
  weekStartDates: string[];
}) {
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<"month" | "all">("month");
  const [isRemoving, setIsRemoving] = useState(false);
  const router = useRouter();

  async function handleRemove() {
    setIsRemoving(true);
    try {
      await removeTeamPerformanceParameter(parameterId, scope, scope === "month" ? weekStartDates : undefined);
      toast.success(scope === "all" ? `${parameterName} removed` : `${parameterName} cleared for ${periodLabel}`);
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove parameter");
    } finally {
      setIsRemoving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Remove</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remove &quot;{parameterName}&quot;</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <label className="flex items-start gap-2">
            <input
              type="radio"
              name="remove-scope"
              className="mt-1"
              checked={scope === "month"}
              onChange={() => setScope("month")}
            />
            <span>
              <span className="font-medium">Just for {periodLabel}</span> — clears everyone&apos;s target/achieved for
              this month only. The parameter stays and can be used again in other months.
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input
              type="radio"
              name="remove-scope"
              className="mt-1"
              checked={scope === "all"}
              onChange={() => setScope("all")}
            />
            <span>
              <span className="font-medium">Entirely</span> — removes the parameter and every target/achieved ever
              recorded against it, in every month. Can&apos;t be undone.
            </span>
          </label>
        </div>
        <DialogFooter>
          <Button variant="destructive" onClick={handleRemove} disabled={isRemoving}>
            {isRemoving ? "Removing..." : scope === "all" ? "Remove entirely" : `Remove for ${periodLabel}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function numberOrNull(v: string) {
  if (v === "") return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

export function RecordPerformanceDialog({
  parameterId,
  parameterName,
  teamMemberId,
  weekStartDate,
  weekLabel,
  current,
  isOverride = false,
}: {
  parameterId: string;
  parameterName: string;
  teamMemberId: string;
  weekStartDate: string;
  weekLabel: string;
  current: { target: number | null; achieved: number | null } | null;
  isOverride?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<PerformanceRecordFormValues>({
    resolver: zodResolver(performanceRecordFormSchema),
    defaultValues: {
      parameter_id: parameterId,
      team_member_id: teamMemberId,
      week_start_date: weekStartDate,
      target: current?.target ?? null,
      achieved: current?.achieved ?? null,
      override_reason: "",
    },
  });

  async function onSubmit(values: PerformanceRecordFormValues) {
    try {
      await upsertPerformanceRecord(values);
      toast.success(`${parameterName} updated`);
      form.reset(values);
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    }
  }

  // The form lives as long as the table cell, so closing without Save used to
  // leave the typed numbers in it: reopening "Set" showed them as if saved
  // while the table (and org managers) had nothing. Warn before discarding,
  // and always reopen on what's actually saved.
  const [typedTarget, typedAchieved] = useWatch({ control: form.control, name: ["target", "achieved"] });
  const hasUnsavedChanges =
    (typedTarget ?? null) !== (current?.target ?? null) || (typedAchieved ?? null) !== (current?.achieved ?? null);
  function handleOpenChange(next: boolean) {
    if (!next) {
      if (hasUnsavedChanges && !window.confirm("These numbers aren't saved yet. Close without saving?")) {
        return;
      }
      form.reset({
        parameter_id: parameterId,
        team_member_id: teamMemberId,
        week_start_date: weekStartDate,
        target: current?.target ?? null,
        achieved: current?.achieved ?? null,
        override_reason: "",
      });
    }
    setOpen(next);
  }

  // Validation errors on a field with no visible message (e.g. the hidden
  // override reason) would otherwise make Save do nothing at all.
  function onInvalid(errors: FieldErrors<PerformanceRecordFormValues>) {
    const first = Object.values(errors)[0];
    toast.error(first?.message ? String(first.message) : "Couldn't save — check the values and try again");
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>
          {current &&(current.target !== null || current.achieved !== null)
            ? `${current.target ?? "—"} / ${current.achieved ?? "—"}`
            : "Set"}
        </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {parameterName} — {weekLabel}
          </DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit, onInvalid)} className="space-y-4">
            <FormField
              control={form.control}
              name="target"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Target</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      value={field.value ?? ""}
                      onChange={(e) => field.onChange(numberOrNull(e.target.value))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="achieved"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Achieved</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      value={field.value ?? ""}
                      onChange={(e) => field.onChange(numberOrNull(e.target.value))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <OverrideReasonField
              control={form.control}
              name="override_reason"
              visible={isOverride && !!current && (current.target !== null || current.achieved !== null)}
            />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

// Inline add box instead of a dialog: type, press Enter, and the field clears
// and keeps focus so an SM can enter a whole week's tasks for one Junior
// Manager without opening and closing a dialog per task (or losing their
// place in the page — router.refresh() doesn't scroll).
export function QuickAddWeeklyTask({
  teamMemberId,
  weekStartDate,
}: {
  teamMemberId: string;
  weekStartDate: string;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [isPending, setIsPending] = useState(false);

  async function submit() {
    const task = text.trim();
    if (task.length < 2) {
      if (task.length > 0) toast.error("Task is too short");
      return;
    }
    setIsPending(true);
    try {
      await addWeeklyTask({ team_member_id: teamMemberId, week_start_date: weekStartDate, task_text: task });
      setText("");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add task");
    } finally {
      setIsPending(false);
      inputRef.current?.focus();
    }
  }

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Input
        ref={inputRef}
        value={text}
        maxLength={300}
        placeholder="Add a task and press Enter"
        disabled={isPending}
        onChange={(e) => setText(e.target.value)}
      />
      <Button type="submit" variant="outline" size="sm" disabled={isPending || text.trim().length < 2}>
        Add
      </Button>
    </form>
  );
}

export function WeeklyTaskCheckbox({ id, isCompleted }: { id: string; isCompleted: boolean }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleChange(checked: boolean) {
    setIsPending(true);
    try {
      await toggleWeeklyTask(id, checked);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    } finally {
      setIsPending(false);
    }
  }

  return <Checkbox checked={isCompleted} disabled={isPending} onCheckedChange={(v) => handleChange(!!v)} />;
}

export function RemoveWeeklyTaskButton({ id }: { id: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      await removeWeeklyTask(id);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="ghost" size="icon-xs" onClick={handleClick} disabled={isPending}>
      ×
    </Button>
  );
}

// A free-text comment for one Junior Manager's week. Saved with the button
// (not on blur) so half-typed text never gets written; clearing it and saving
// removes the comment.
export function WeekCommentBox({
  teamMemberId,
  memberName,
  weekStartDate,
  initialComment,
  initialVisible,
}: {
  teamMemberId: string;
  memberName: string;
  weekStartDate: string;
  initialComment: string | null;
  initialVisible: boolean;
}) {
  const router = useRouter();
  const saved = initialComment ?? "";
  const [text, setText] = useState(saved);
  const [visible, setVisible] = useState(initialVisible);
  const [isPending, setIsPending] = useState(false);
  const dirty = text.trim() !== saved.trim() || (text.trim() !== "" && visible !== initialVisible);

  async function save() {
    setIsPending(true);
    const { error } = await saveWeekComment({
      team_member_id: teamMemberId,
      week_start_date: weekStartDate,
      comment: text,
      visible_to_member: visible,
    });
    setIsPending(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success(text.trim() === "" ? "Comment cleared" : "Comment saved");
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <Textarea
        rows={3}
        value={text}
        maxLength={2000}
        placeholder="Optional comment for this week"
        disabled={isPending}
        onChange={(e) => setText(e.target.value)}
      />
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={visible} disabled={isPending} onCheckedChange={(v) => setVisible(!!v)} />
        Let {memberName} read this comment
      </label>
      {dirty && (
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={save} disabled={isPending}>
            {isPending ? "Saving..." : "Save comment"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setText(saved);
              setVisible(initialVisible);
            }}
            disabled={isPending}
          >
            Cancel
          </Button>
        </div>
      )}
    </div>
  );
}
