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
import {
  leadershipTrackingFormSchema,
  type LeadershipTrackingFormValues,
  LEADERSHIP_STAGES,
} from "@/lib/validation/leadership-tracking";
import { upsertLeadershipTracking } from "@/lib/actions/leadership-tracking";
import { formatPeriod } from "@/lib/period";
import { OverrideReasonField } from "@/components/shared/override-reason-field";

export function LeadershipDialog({
  teamMemberId,
  teamMemberName,
  period,
  current,
  isOverride = false,
}: {
  teamMemberId: string;
  teamMemberName: string;
  period: string;
  current: { stage: number; remarks: string } | null;
  isOverride?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<LeadershipTrackingFormValues>({
    resolver: zodResolver(leadershipTrackingFormSchema),
    defaultValues: {
      team_member_id: teamMemberId,
      period,
      stage: current?.stage ?? 1,
      remarks: current?.remarks ?? "",
      override_reason: "",
    },
  });

  async function onSubmit(values: LeadershipTrackingFormValues) {
    try {
      await upsertLeadershipTracking(values);
      toast.success(`${teamMemberName} updated`);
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
          {current ? "Edit" : "Set stage"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {teamMemberName} — {formatPeriod(period)}
          </DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="stage"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Leadership Stage</FormLabel>
                  <Select
                    value={String(field.value)}
                    onValueChange={(v) => field.onChange(Number(v))}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue>
                          {(value: string | null) => (value ? `Stage ${value}` : "Select stage")}
                        </SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {LEADERSHIP_STAGES.map((s) => (
                        <SelectItem key={s} value={String(s)}>
                          Stage {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="remarks"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Leadership Remarks</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <OverrideReasonField
              control={form.control}
              name="override_reason"
              visible={isOverride && !!current}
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
