"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { smTaskFormSchema, type SmTaskFormValues, SM_PERIOD_TYPES } from "@/lib/validation/sm-tasks";
import { createSmTask, removeSmTask } from "@/lib/actions/sm-tasks";
import { currentPeriod, formatPeriod } from "@/lib/period";
import { weeksInMonth, formatWeekLabel } from "@/lib/week";

const PERIOD_TYPE_LABELS: Record<(typeof SM_PERIOD_TYPES)[number], string> = {
  monthly: "Monthly",
  weekly: "Weekly",
};

// `period` is the month being viewed on the page (so assigning while browsing
// another month lands in that month); defaults to the current month.
export function AddSmTaskDialog({
  seniorManagerId,
  period = currentPeriod(),
}: {
  seniorManagerId: string;
  period?: string;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const weeks = weeksInMonth(period);
  const form = useForm<SmTaskFormValues>({
    resolver: zodResolver(smTaskFormSchema),
    defaultValues: {
      senior_manager_id: seniorManagerId,
      task_text: "",
      period_type: "monthly",
      period_date: period,
    },
  });
  const periodType = form.watch("period_type");

  async function onSubmit(values: SmTaskFormValues) {
    try {
      await createSmTask(values);
      toast.success("Task assigned");
      setOpen(false);
      form.reset({ senior_manager_id: seniorManagerId, task_text: "", period_type: "monthly", period_date: period });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to assign task");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
          + Task
        </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign a task</DialogTitle>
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
                    <Textarea {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="period_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Cadence</FormLabel>
                  <Select
                    value={field.value}
                    onValueChange={(value) => {
                      if (!value) return;
                      field.onChange(value);
                      form.setValue("period_date", value === "weekly" ? weeks[0] : period);
                    }}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select cadence">
                          {(value: string | null) =>
                            value ? PERIOD_TYPE_LABELS[value as keyof typeof PERIOD_TYPE_LABELS] : "Select cadence"
                          }
                        </SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {SM_PERIOD_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {PERIOD_TYPE_LABELS[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            {periodType === "weekly" ? (
              <FormField
                control={form.control}
                name="period_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Week</FormLabel>
                    <Select value={field.value} onValueChange={(value) => value && field.onChange(value)}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Select a week">
                            {(value: string | null) => (value ? formatWeekLabel(value) : "Select a week")}
                          </SelectValue>
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {weeks.map((w) => (
                          <SelectItem key={w} value={w}>
                            {formatWeekLabel(w)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : (
              <p className="text-muted-foreground text-sm">Month: {formatPeriod(period)}</p>
            )}
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Assigning..." : "Assign"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function RemoveSmTaskButton({ id }: { id: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      await removeSmTask(id);
      toast.success("Task removed");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={handleClick} disabled={isPending}>
      Remove
    </Button>
  );
}
