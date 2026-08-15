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
import { lecPhaseFormSchema, type LecPhaseFormValues } from "@/lib/validation/lec";
import { createLecPhase, updateLecPhase, setLecPhaseActive } from "@/lib/actions/lec";
import type { Tables } from "@/lib/types/database.types";

function LecPhaseFormFields({
  form,
  departments,
}: {
  form: ReturnType<typeof useForm<LecPhaseFormValues>>;
  departments: Tables<"departments">[];
}) {
  return (
    <>
      <FormField
        control={form.control}
        name="department_id"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Department</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select department">
                    {(value: string | null) =>
                      departments.find((d) => d.id === value)?.name ?? "Select department"
                    }
                  </SelectValue>
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {departments.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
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
        name="phase_name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>LEC Phase</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="phase_order"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Order</FormLabel>
            <FormControl>
              <Input
                type="number"
                min={0}
                {...field}
                onChange={(e) => field.onChange(e.target.valueAsNumber || 0)}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="vp_mb_instructions"
        render={({ field }) => (
          <FormItem>
            <FormLabel>What the VP should implement for MB</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="tl_gb_instructions"
        render={({ field }) => (
          <FormItem>
            <FormLabel>What the Team Leader should implement for GB</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="instructions"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Instructions</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="resources"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Resources</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}

export function CreateLecPhaseDialog({ departments }: { departments: Tables<"departments">[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<LecPhaseFormValues>({
    resolver: zodResolver(lecPhaseFormSchema),
    defaultValues: {
      department_id: "",
      phase_name: "",
      phase_order: 0,
      vp_mb_instructions: "",
      tl_gb_instructions: "",
      instructions: "",
      resources: "",
    },
  });

  async function onSubmit(values: LecPhaseFormValues) {
    try {
      await createLecPhase(values);
      toast.success("LEC phase created");
      setOpen(false);
      form.reset();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create LEC phase");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger>
        <Button>New LEC phase</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create LEC phase</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <LecPhaseFormFields form={form} departments={departments} />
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

export function EditLecPhaseDialog({
  phase,
  departments,
}: {
  phase: Tables<"lec_phases">;
  departments: Tables<"departments">[];
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<LecPhaseFormValues>({
    resolver: zodResolver(lecPhaseFormSchema),
    defaultValues: {
      department_id: phase.department_id,
      phase_name: phase.phase_name,
      phase_order: phase.phase_order,
      vp_mb_instructions: phase.vp_mb_instructions ?? "",
      tl_gb_instructions: phase.tl_gb_instructions ?? "",
      instructions: phase.instructions ?? "",
      resources: phase.resources ?? "",
    },
  });

  async function onSubmit(values: LecPhaseFormValues) {
    try {
      await updateLecPhase(phase.id, values);
      toast.success("LEC phase updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update LEC phase");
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
          <DialogTitle>Edit {phase.phase_name}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <LecPhaseFormFields form={form} departments={departments} />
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

export function ToggleLecPhaseActiveButton({ phase }: { phase: Tables<"lec_phases"> }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      await setLecPhaseActive(phase.id, !phase.is_active);
      toast.success(phase.is_active ? "Phase archived" : "Phase restored");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update phase");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={handleClick} disabled={isPending}>
      {phase.is_active ? "Archive" : "Restore"}
    </Button>
  );
}
