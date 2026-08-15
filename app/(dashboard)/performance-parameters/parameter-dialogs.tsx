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
  performanceParameterFormSchema,
  type PerformanceParameterFormValues,
} from "@/lib/validation/performance";
import {
  createDepartmentPerformanceParameter,
  setPerformanceParameterActive,
} from "@/lib/actions/performance";
import type { Tables } from "@/lib/types/database.types";

export function CreateParameterDialog({ departments }: { departments: Tables<"departments">[] }) {
  const [open, setOpen] = useState(false);
  const [departmentId, setDepartmentId] = useState<string | undefined>(departments[0]?.id);
  const router = useRouter();
  const form = useForm<PerformanceParameterFormValues>({
    resolver: zodResolver(performanceParameterFormSchema),
    defaultValues: { parameter_name: "" },
  });

  async function onSubmit(values: PerformanceParameterFormValues) {
    if (!departmentId) return;
    try {
      await createDepartmentPerformanceParameter(departmentId, values);
      toast.success("Parameter created");
      setOpen(false);
      form.reset();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create parameter");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger>
        <Button>New default parameter</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create department-wide performance parameter</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormItem>
              <FormLabel>Department</FormLabel>
              <Select
                value={departmentId}
                onValueChange={(value) => setDepartmentId(value ?? undefined)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select department">
                    {(value: string | null) =>
                      departments.find((d) => d.id === value)?.name ?? "Select department"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {departments.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormItem>
            <FormField
              control={form.control}
              name="parameter_name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Parameter name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Recruitments" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting || !departmentId}>
                {form.formState.isSubmitting ? "Creating..." : "Create"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function ToggleParameterActiveButton({ parameter }: { parameter: Tables<"performance_parameters"> }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      await setPerformanceParameterActive(parameter.id, !parameter.is_active);
      toast.success(parameter.is_active ? "Parameter archived" : "Parameter restored");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={handleClick} disabled={isPending}>
      {parameter.is_active ? "Archive" : "Restore"}
    </Button>
  );
}
