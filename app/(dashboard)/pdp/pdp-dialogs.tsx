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
  personalPdpFormSchema,
  type PersonalPdpFormValues,
  PDP_STATUSES,
  PREDEFINED_PDPS,
} from "@/lib/validation/personal-pdp";
import { createPersonalPdp, updatePersonalPdp } from "@/lib/actions/personal-pdp";
import { OverrideReasonField } from "@/components/shared/override-reason-field";
import type { Tables } from "@/lib/types/database.types";

const STATUS_LABELS: Record<(typeof PDP_STATUSES)[number], string> = {
  not_started: "Not Started",
  ongoing: "Ongoing",
  completed: "Completed",
  on_hold: "On Hold",
};

const CUSTOM_OPTION = "__custom__";

function PdpFormFields({ form }: { form: ReturnType<typeof useForm<PersonalPdpFormValues>> }) {
  const isCustom = form.watch("is_custom");
  const pdpName = form.watch("pdp_name");

  return (
    <>
      <FormItem>
        <FormLabel>PDP</FormLabel>
        <Select
          value={isCustom ? CUSTOM_OPTION : pdpName}
          onValueChange={(value) => {
            if (value === CUSTOM_OPTION) {
              form.setValue("is_custom", true);
              form.setValue("pdp_name", "");
            } else {
              form.setValue("is_custom", false);
              form.setValue("pdp_name", value ?? "");
            }
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select a PDP">
              {(value: string | null) =>
                value === CUSTOM_OPTION ? "Custom PDP" : (value ?? "Select a PDP")
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {PREDEFINED_PDPS.map((p) => (
              <SelectItem key={p} value={p}>
                {p}
              </SelectItem>
            ))}
            <SelectItem value={CUSTOM_OPTION}>Custom PDP</SelectItem>
          </SelectContent>
        </Select>
      </FormItem>
      {isCustom && (
        <FormField
          control={form.control}
          name="pdp_name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Custom PDP name</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
      <FormField
        control={form.control}
        name="description"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Description</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="action_steps"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Action Steps</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="status"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Status</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {(value: (typeof PDP_STATUSES)[number] | null) =>
                      value ? STATUS_LABELS[value] : "Select status"
                    }
                  </SelectValue>
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {PDP_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {STATUS_LABELS[s]}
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
        name="target_date"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Target Date</FormLabel>
            <FormControl>
              <Input type="date" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="completion_percentage"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Completion %</FormLabel>
            <FormControl>
              <Input
                type="number"
                min={0}
                max={100}
                {...field}
                onChange={(e) => field.onChange(e.target.valueAsNumber || 0)}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}

export function AddPdpDialog({ disabled }: { disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<PersonalPdpFormValues>({
    resolver: zodResolver(personalPdpFormSchema),
    defaultValues: {
      pdp_name: "",
      is_custom: false,
      description: "",
      action_steps: "",
      status: "not_started",
      target_date: "",
      completion_percentage: 0,
    },
  });

  async function onSubmit(values: PersonalPdpFormValues) {
    try {
      await createPersonalPdp(values);
      toast.success("PDP added");
      setOpen(false);
      form.reset();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add PDP");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger>
        <Button disabled={disabled}>Add PDP</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add Personal Development Plan</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <PdpFormFields form={form} />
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

export function EditPdpDialog({
  pdp,
  isOverride = false,
}: {
  pdp: Tables<"personal_pdps">;
  isOverride?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<PersonalPdpFormValues>({
    resolver: zodResolver(personalPdpFormSchema),
    defaultValues: {
      pdp_name: pdp.pdp_name,
      is_custom: pdp.is_custom,
      description: pdp.description ?? "",
      action_steps: pdp.action_steps ?? "",
      status: pdp.status,
      target_date: pdp.target_date ?? "",
      completion_percentage: pdp.completion_percentage,
      override_reason: "",
    },
  });

  async function onSubmit(values: PersonalPdpFormValues) {
    try {
      await updatePersonalPdp(pdp.id, values);
      toast.success("PDP updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update PDP");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger>
        <Button variant="ghost" size="sm">
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit {pdp.pdp_name}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <PdpFormFields form={form} />
            <OverrideReasonField control={form.control} name="override_reason" visible={isOverride} />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
