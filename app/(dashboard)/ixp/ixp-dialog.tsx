"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
  ixpTrackingFormSchema,
  type IxpTrackingFormValues,
  IXP_INTEREST,
  IXP_PROGRAM,
} from "@/lib/validation/ixp-tracking";
import { upsertIxpTracking } from "@/lib/actions/ixp-tracking";
import { OverrideReasonField } from "@/components/shared/override-reason-field";

const INTEREST_LABELS: Record<(typeof IXP_INTEREST)[number], string> = {
  yes: "Yes",
  maybe: "Maybe",
  no: "No",
};
const PROGRAM_LABELS: Record<(typeof IXP_PROGRAM)[number], string> = {
  ogv: "oGV",
  ogt: "oGT",
};

export function IxpDialog({
  teamMemberId,
  teamMemberName,
  current,
  isOverride = false,
}: {
  teamMemberId: string;
  teamMemberName: string;
  current: { interest: (typeof IXP_INTEREST)[number]; program_type: (typeof IXP_PROGRAM)[number] | null } | null;
  isOverride?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<IxpTrackingFormValues>({
    resolver: zodResolver(ixpTrackingFormSchema),
    defaultValues: {
      team_member_id: teamMemberId,
      interest: current?.interest ?? "no",
      program_type: current?.program_type ?? null,
      override_reason: "",
    },
  });

  const interest = form.watch("interest");

  async function onSubmit(values: IxpTrackingFormValues) {
    try {
      await upsertIxpTracking(values);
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
          {current ? "Edit" : "Set interest"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{teamMemberName} — iXP Interest</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="interest"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Interested in iXP?</FormLabel>
                  <Select
                    value={field.value}
                    onValueChange={(v) => {
                      field.onChange(v);
                      if (v === "no") form.setValue("program_type", null);
                    }}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue>
                          {(value: (typeof IXP_INTEREST)[number] | null) =>
                            value ? INTEREST_LABELS[value] : "Select"
                          }
                        </SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {IXP_INTEREST.map((i) => (
                        <SelectItem key={i} value={i}>
                          {INTEREST_LABELS[i]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            {interest !== "no" && (
              <FormField
                control={form.control}
                name="program_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Program</FormLabel>
                    <Select value={field.value ?? undefined} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue>
                            {(value: (typeof IXP_PROGRAM)[number] | null) =>
                              value ? PROGRAM_LABELS[value] : "Select program"
                            }
                          </SelectValue>
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {IXP_PROGRAM.map((p) => (
                          <SelectItem key={p} value={p}>
                            {PROGRAM_LABELS[p]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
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
