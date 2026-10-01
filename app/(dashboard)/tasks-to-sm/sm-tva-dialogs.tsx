"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { smTvaFormSchema, type SmTvaFormValues, SM_PERIOD_TYPES } from "@/lib/validation/sm-tasks";
import { upsertSmTva, removeSmTva } from "@/lib/actions/sm-tasks";
import { currentPeriod, formatPeriod } from "@/lib/period";
import { weeksInMonth, formatWeekLabel } from "@/lib/week";

const PERIOD_TYPE_LABELS: Record<(typeof SM_PERIOD_TYPES)[number], string> = {
  monthly: "Monthly",
  weekly: "Weekly",
};

type Existing = {
  parameter_name: string;
  period_type: "monthly" | "weekly";
  period_date: string;
  target: number | null;
  achieved: number | null;
};

export function AddSmTvaDialog({
  seniorManagerId,
  existing,
  period = currentPeriod(),
}: {
  seniorManagerId: string;
  existing?: Existing;
  // The month being viewed on the page; defaults to the current month.
  period?: string;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const weeks = weeksInMonth(period);
  const defaults: SmTvaFormValues = {
    senior_manager_id: seniorManagerId,
    parameter_name: existing?.parameter_name ?? "",
    period_type: existing?.period_type ?? "monthly",
    period_date: existing?.period_date ?? period,
    target: existing?.target ?? null,
    achieved: existing?.achieved ?? null,
  };
  const form = useForm<SmTvaFormValues>({
    resolver: zodResolver(smTvaFormSchema),
    defaultValues: defaults,
  });
  const periodType = form.watch("period_type");

  async function onSubmit(values: SmTvaFormValues) {
    try {
      await upsertSmTva(values);
      toast.success("Target vs Achieved saved");
      setOpen(false);
      if (!existing) form.reset(defaults);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>
          {existing ? "Edit" : "+ TvA"}
        </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{existing ? "Edit" : "Add"} Target vs Achieved</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="parameter_name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Parameter</FormLabel>
                  <FormControl>
                    <Input {...field} disabled={!!existing} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {existing ? (
              <p className="text-muted-foreground text-sm">
                {PERIOD_TYPE_LABELS[existing.period_type]} —{" "}
                {existing.period_type === "weekly" ? formatWeekLabel(existing.period_date) : formatPeriod(existing.period_date)}
              </p>
            ) : (
              <>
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
              </>
            )}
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

function numberOrNull(v: string) {
  if (v === "") return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

export function RemoveSmTvaButton({ id }: { id: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      await removeSmTva(id);
      toast.success("Removed");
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
