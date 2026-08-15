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
  DialogDescription,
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
  departmentFormSchema,
  type DepartmentFormValues,
  DEPARTMENT_TYPES,
  DEPARTMENT_TYPE_LABELS,
} from "@/lib/validation/department";
import { createDepartment, renameDepartment, setDepartmentActive, deleteDepartment } from "@/lib/actions/departments";
import { DeleteWithExportDialog } from "@/components/shared/delete-with-export-dialog";
import type { Tables } from "@/lib/types/database.types";

function DepartmentTypeField({ form }: { form: ReturnType<typeof useForm<DepartmentFormValues>> }) {
  return (
    <FormField
      control={form.control}
      name="department_type"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Type</FormLabel>
          <Select value={field.value} onValueChange={(v) => v && field.onChange(v)}>
            <FormControl>
              <SelectTrigger className="w-full">
                <SelectValue>
                  {(value: (typeof DEPARTMENT_TYPES)[number] | null) =>
                    value ? DEPARTMENT_TYPE_LABELS[value] : "Select type"
                  }
                </SelectValue>
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {DEPARTMENT_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {DEPARTMENT_TYPE_LABELS[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function CreateDepartmentDialog() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<DepartmentFormValues>({
    resolver: zodResolver(departmentFormSchema),
    defaultValues: { name: "", department_type: "front_office" },
  });

  async function onSubmit(values: DepartmentFormValues) {
    try {
      await createDepartment(values);
      toast.success(`Department "${values.name}" created`);
      setOpen(false);
      form.reset();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create department");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>New department</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create department</DialogTitle>
          <DialogDescription>
            Add a new department to the organization. This does not need to be one of a fixed
            set — departments can be added or archived at any time.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Department name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Marketing" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DepartmentTypeField form={form} />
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

export function RenameDepartmentDialog({ department }: { department: Tables<"departments"> }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<DepartmentFormValues>({
    resolver: zodResolver(departmentFormSchema),
    defaultValues: { name: department.name, department_type: department.department_type },
  });

  async function onSubmit(values: DepartmentFormValues) {
    try {
      await renameDepartment(department.id, values);
      toast.success("Department updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update department");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>
          Edit
        </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit department</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Department name</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DepartmentTypeField form={form} />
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

export function ToggleDepartmentActiveButton({
  department,
}: {
  department: Tables<"departments">;
}) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      await setDepartmentActive(department.id, !department.is_active);
      toast.success(department.is_active ? "Department archived" : "Department restored");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update department");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={handleClick} disabled={isPending}>
      {department.is_active ? "Archive" : "Restore"}
    </Button>
  );
}

export function DeleteDepartmentButton({ department }: { department: Tables<"departments"> }) {
  const router = useRouter();

  async function handleDelete() {
    await deleteDepartment(department.id);
    toast.success("Department deleted");
    router.refresh();
  }

  return (
    <DeleteWithExportDialog
      entityType="departments"
      id={department.id}
      label={department.name}
      onConfirmDelete={handleDelete}
    />
  );
}
