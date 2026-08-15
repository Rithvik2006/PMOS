"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  teamPdpFormSchema,
  type TeamPdpFormValues,
  teamPdpActionStepFormSchema,
  type TeamPdpActionStepFormValues,
  quarterProgressNotesFormSchema,
  type QuarterProgressNotesFormValues,
} from "@/lib/validation/team-pdp";
import {
  createTeamPdp,
  removeTeamPdp,
  addActionStep,
  updateActionStep,
  removeActionStep,
  toggleActionStepCompleted,
  updateQuarterProgressNotes,
} from "@/lib/actions/team-pdp";
import { PREDEFINED_PDPS } from "@/lib/validation/personal-pdp";
import { OverrideReasonField } from "@/components/shared/override-reason-field";
import type { Tables } from "@/lib/types/database.types";

const CUSTOM_OPTION = "__custom__";

export function AddTeamPdpDialog({ teamMemberId, disabled }: { teamMemberId: string; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<TeamPdpFormValues>({
    resolver: zodResolver(teamPdpFormSchema),
    defaultValues: { team_member_id: teamMemberId, pdp_name: "", is_custom: false },
  });
  const isCustom = form.watch("is_custom");
  const pdpName = form.watch("pdp_name");

  async function onSubmit(values: TeamPdpFormValues) {
    try {
      await createTeamPdp(values);
      toast.success("PDP added");
      setOpen(false);
      form.reset({ team_member_id: teamMemberId, pdp_name: "", is_custom: false });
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
          <DialogTitle>Add PDP</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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

export function RemoveTeamPdpButton({ id }: { id: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      await removeTeamPdp(id);
      toast.success("PDP removed");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={handleClick} disabled={isPending}>
      Remove PDP
    </Button>
  );
}

function ActionStepFormFields({ form }: { form: ReturnType<typeof useForm<TeamPdpActionStepFormValues>> }) {
  return (
    <>
      <FormField
        control={form.control}
        name="step_text"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Action step</FormLabel>
            <FormControl>
              <Textarea {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="kpi"
        render={({ field }) => (
          <FormItem>
            <FormLabel>KPI</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="measure_of_success"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Measure of Success</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="is_completed"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center gap-2">
            <FormControl>
              <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(!!v)} />
            </FormControl>
            <FormLabel className="!mt-0">Completed</FormLabel>
          </FormItem>
        )}
      />
    </>
  );
}

export function AddActionStepDialog({ teamPdpQuarterId }: { teamPdpQuarterId: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<TeamPdpActionStepFormValues>({
    resolver: zodResolver(teamPdpActionStepFormSchema),
    defaultValues: {
      team_pdp_quarter_id: teamPdpQuarterId,
      step_text: "",
      kpi: "",
      measure_of_success: "",
      is_completed: false,
    },
  });

  async function onSubmit(values: TeamPdpActionStepFormValues) {
    try {
      await addActionStep(values);
      toast.success("Action step added");
      setOpen(false);
      form.reset({
        team_pdp_quarter_id: teamPdpQuarterId,
        step_text: "",
        kpi: "",
        measure_of_success: "",
        is_completed: false,
      });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add action step");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger>
        <Button variant="outline" size="sm">
          Add action step
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add action step</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <ActionStepFormFields form={form} />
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

export function EditActionStepDialog({
  step,
  isOverride = false,
}: {
  step: Tables<"team_pdp_action_steps">;
  isOverride?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<TeamPdpActionStepFormValues>({
    resolver: zodResolver(teamPdpActionStepFormSchema),
    defaultValues: {
      team_pdp_quarter_id: step.team_pdp_quarter_id,
      step_text: step.step_text,
      kpi: step.kpi ?? "",
      measure_of_success: step.measure_of_success ?? "",
      is_completed: step.is_completed,
      override_reason: "",
    },
  });

  async function onSubmit(values: TeamPdpActionStepFormValues) {
    try {
      await updateActionStep(step.id, values);
      toast.success("Action step updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update action step");
    }
  }

  async function handleRemove() {
    try {
      await removeActionStep(step.id);
      toast.success("Action step removed");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove action step");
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
          <DialogTitle>Edit action step</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <ActionStepFormFields form={form} />
            <OverrideReasonField control={form.control} name="override_reason" visible={isOverride} />
            <DialogFooter className="justify-between sm:justify-between">
              <Button type="button" variant="destructive" onClick={handleRemove}>
                Remove
              </Button>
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

export function ActionStepCheckbox({ step }: { step: Tables<"team_pdp_action_steps"> }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleChange(checked: boolean) {
    setIsPending(true);
    try {
      await toggleActionStepCompleted(step.id, checked);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    } finally {
      setIsPending(false);
    }
  }

  return <Checkbox checked={step.is_completed} disabled={isPending} onCheckedChange={(v) => handleChange(!!v)} />;
}

export function QuarterNotesDialog({
  teamPdpQuarterId,
  existingNotes,
  isOverride = false,
}: {
  teamPdpQuarterId: string;
  existingNotes: string | null;
  isOverride?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<QuarterProgressNotesFormValues>({
    resolver: zodResolver(quarterProgressNotesFormSchema),
    defaultValues: {
      team_pdp_quarter_id: teamPdpQuarterId,
      progress_notes: existingNotes ?? "",
      override_reason: "",
    },
  });

  async function onSubmit(values: QuarterProgressNotesFormValues) {
    try {
      await updateQuarterProgressNotes(values);
      toast.success("Notes saved");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save notes");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger>
        <Button variant="ghost" size="sm">
          {existingNotes ? "Edit notes" : "Add notes"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Quarter progress notes</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="progress_notes"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <Textarea {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <OverrideReasonField control={form.control} name="override_reason" visible={isOverride && !!existingNotes} />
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
