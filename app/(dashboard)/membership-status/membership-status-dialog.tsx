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
  membershipStatusFormSchema,
  type MembershipStatusFormValues,
  MEMBERSHIP_STATUS_MATRIX,
  MEMBERSHIP_STATUS_LABELS,
} from "@/lib/validation/membership-status";
import { upsertMembershipStatus } from "@/lib/actions/membership-status";
import { formatPeriod } from "@/lib/period";
import { OverrideReasonField } from "@/components/shared/override-reason-field";

export function MembershipStatusDialog({
  teamMemberId,
  teamMemberName,
  period,
  current,
  isOverride = false,
}: {
  teamMemberId: string;
  teamMemberName: string;
  period: string;
  current: { status: (typeof MEMBERSHIP_STATUS_MATRIX)[number]; remarks: string } | null;
  // True when the viewer is an Administrator/PM Manager/LCP editing a
  // Team Leader's team, not their own.
  isOverride?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<MembershipStatusFormValues>({
    resolver: zodResolver(membershipStatusFormSchema),
    defaultValues: {
      team_member_id: teamMemberId,
      period,
      status: current?.status ?? "na",
      remarks: current?.remarks ?? "",
      override_reason: "",
    },
  });

  async function onSubmit(values: MembershipStatusFormValues) {
    try {
      await upsertMembershipStatus(values);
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
          {current ? "Edit" : "Set status"}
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
              name="status"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Membership Status</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue>
                          {(value: (typeof MEMBERSHIP_STATUS_MATRIX)[number] | null) =>
                            value ? MEMBERSHIP_STATUS_LABELS[value] : "Select status"
                          }
                        </SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {MEMBERSHIP_STATUS_MATRIX.map((s) => (
                        <SelectItem key={s} value={s}>
                          {MEMBERSHIP_STATUS_LABELS[s]}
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
                  <FormLabel>Remarks</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Explain the reason for this status" />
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
