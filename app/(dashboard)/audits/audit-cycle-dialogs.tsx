"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { auditCycleFormSchema, type AuditCycleFormValues } from "@/lib/validation/audit";
import { createAuditCycle, updateAuditCycle } from "@/lib/actions/audit";
import { currentPeriod } from "@/lib/period";
import { istInputToISOString, isoToISTInputValue } from "@/lib/date";
import type { Tables } from "@/lib/types/database.types";

export function CreateAuditCycleDialog() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<AuditCycleFormValues>({
    resolver: zodResolver(auditCycleFormSchema),
    defaultValues: {
      name: "",
      period: currentPeriod(),
      description: "",
      start_date: isoToISTInputValue(new Date().toISOString()),
      submission_deadline: "",
    },
  });

  async function onSubmit(values: AuditCycleFormValues) {
    try {
      const cycle = await createAuditCycle({
        ...values,
        description: values.description || null,
        // The form's datetime-local values are IST wall-clock time typed
        // by the manager — convert to a real instant before sending.
        start_date: istInputToISOString(values.start_date),
        submission_deadline: istInputToISOString(values.submission_deadline),
      });
      toast.success("Audit cycle created");
      setOpen(false);
      form.reset();
      router.push(`/audits/${cycle.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create audit cycle");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>New audit cycle</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create audit cycle</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. August 2026 Audit" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="period"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Period (month)</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="start_date"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Start date &amp; time (IST)</FormLabel>
                  <FormControl>
                    <Input type="datetime-local" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="submission_deadline"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Submission deadline (IST)</FormLabel>
                  <FormControl>
                    <Input type="datetime-local" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Creating..." : "Create"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function EditAuditCycleDialog({ cycle }: { cycle: Tables<"audit_cycles"> }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<AuditCycleFormValues>({
    resolver: zodResolver(auditCycleFormSchema),
    defaultValues: {
      name: cycle.name,
      period: cycle.period,
      description: cycle.description ?? "",
      start_date: isoToISTInputValue(cycle.start_date),
      submission_deadline: isoToISTInputValue(cycle.submission_deadline),
    },
  });

  async function onSubmit(values: AuditCycleFormValues) {
    try {
      await updateAuditCycle(cycle.id, {
        ...values,
        description: values.description || null,
        start_date: istInputToISOString(values.start_date),
        submission_deadline: istInputToISOString(values.submission_deadline),
      });
      toast.success("Audit cycle updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update audit cycle");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>Edit</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit audit cycle</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="period"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Period (month)</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="start_date"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Start date &amp; time (IST)</FormLabel>
                  <FormControl>
                    <Input type="datetime-local" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="submission_deadline"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Submission deadline (IST)</FormLabel>
                  <FormControl>
                    <Input type="datetime-local" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Saving..." : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
