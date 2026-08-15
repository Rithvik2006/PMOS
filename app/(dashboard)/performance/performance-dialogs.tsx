"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  weeklyTaskFormSchema,
  type WeeklyTaskFormValues,
} from "@/lib/validation/performance";
import {
  createTeamPerformanceParameter,
  upsertPerformanceRecord,
  addWeeklyTask,
  toggleWeeklyTask,
  removeWeeklyTask,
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
      <DialogTrigger>
        <Button variant="outline">Add custom parameter</Button>
      </DialogTrigger>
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
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger>
        <Button variant="ghost" size="sm">
          {current && (current.target !== null || current.achieved !== null)
            ? `${current.target ?? "—"} / ${current.achieved ?? "—"}`
            : "Set"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {parameterName} — {weekLabel}
          </DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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

export function AddWeeklyTaskDialog({
  teamMemberId,
  weekStartDate,
}: {
  teamMemberId: string;
  weekStartDate: string;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<WeeklyTaskFormValues>({
    resolver: zodResolver(weeklyTaskFormSchema),
    defaultValues: { team_member_id: teamMemberId, week_start_date: weekStartDate, task_text: "" },
  });

  async function onSubmit(values: WeeklyTaskFormValues) {
    try {
      await addWeeklyTask(values);
      toast.success("Task added");
      setOpen(false);
      form.reset({ team_member_id: teamMemberId, week_start_date: weekStartDate, task_text: "" });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add task");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger>
        <Button variant="ghost" size="sm">
          + Task
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add weekly task</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="task_text"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Task</FormLabel>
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
