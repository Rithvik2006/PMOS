"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  performanceParameterFormSchema,
  type PerformanceParameterFormValues,
} from "@/lib/validation/performance";
import {
  createDepartmentPerformanceParameter,
  bulkCreateDepartmentPerformanceParameters,
  deleteDepartmentPerformanceParameter,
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
      <DialogTrigger render={<Button />}>New default parameter</DialogTrigger>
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

// Add one or more parameter names to one or more departments in a single
// submit (a name x department cartesian product), instead of repeating the
// single-name/single-department dialog per combination.
export function BulkCreateParametersDialog({ departments }: { departments: Tables<"departments">[] }) {
  const [open, setOpen] = useState(false);
  const [departmentIds, setDepartmentIds] = useState<Set<string>>(new Set());
  const [namesText, setNamesText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();

  function toggleDepartment(id: string) {
    setDepartmentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const parameterNames = Array.from(
    new Set(
      namesText
        .split("\n")
        .map((n) => n.trim())
        .filter(Boolean),
    ),
  );

  async function handleSubmit() {
    setIsSubmitting(true);
    try {
      const created = await bulkCreateDepartmentPerformanceParameters({
        department_ids: Array.from(departmentIds),
        parameter_names: parameterNames,
      });
      toast.success(`Created ${created.length} parameter${created.length === 1 ? "" : "s"}`);
      setOpen(false);
      setDepartmentIds(new Set());
      setNamesText("");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create parameters");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>Bulk add</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Bulk add performance parameters</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Departments</label>
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border p-2">
              {departments.map((d) => (
                <label key={d.id} className="hover:bg-accent flex items-center gap-2 rounded px-1.5 py-1 text-sm">
                  <Checkbox
                    checked={departmentIds.has(d.id)}
                    onCheckedChange={() => toggleDepartment(d.id)}
                  />
                  <span>{d.name}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Parameter names (one per line)</label>
            <Textarea
              rows={5}
              placeholder={"e.g.\nRecruitments\nEvents Organized"}
              value={namesText}
              onChange={(e) => setNamesText(e.target.value)}
            />
            <p className="text-muted-foreground text-xs">
              {parameterNames.length} name{parameterNames.length === 1 ? "" : "s"} × {departmentIds.size}{" "}
              department{departmentIds.size === 1 ? "" : "s"} = {parameterNames.length * departmentIds.size}{" "}
              parameter{parameterNames.length * departmentIds.size === 1 ? "" : "s"} will be created
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting || departmentIds.size === 0 || parameterNames.length === 0}
          >
            {isSubmitting ? "Creating..." : "Create"}
          </Button>
        </DialogFooter>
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

export function DeleteParameterButton({ parameter }: { parameter: Tables<"performance_parameters"> }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    if (
      !window.confirm(
        `Permanently delete "${parameter.parameter_name}"? This also deletes every performance record ` +
          "(targets and achieved values) logged against it for every team member. This cannot be undone.",
      )
    ) {
      return;
    }
    setIsPending(true);
    try {
      await deleteDepartmentPerformanceParameter(parameter.id);
      toast.success("Parameter deleted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete parameter");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="destructive" size="sm" onClick={handleClick} disabled={isPending}>
      Delete
    </Button>
  );
}
