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
import { pdpTaskFormSchema, type PdpTaskFormValues } from "@/lib/validation/pdp-tribes";
import { addPdpTask, updatePdpTask, removePdpTask } from "@/lib/actions/pdp-tribes";
import { MemberAssignmentField, type EnrolledMemberOption } from "./member-assignment-field";
import type { Tables } from "@/lib/types/database.types";

function Fields({
  form,
  members,
}: {
  form: ReturnType<typeof useForm<PdpTaskFormValues>>;
  members: EnrolledMemberOption[];
}) {
  return (
    <>
      <FormField
        control={form.control}
        name="title"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Title</FormLabel>
            <FormControl>
              <Input placeholder="e.g. Shadow a senior manager for a day" {...field} />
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
            <FormLabel>Description (optional)</FormLabel>
            <FormControl>
              <Textarea rows={3} {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <label className="flex items-center gap-2 text-sm font-medium">
        <Checkbox checked={form.watch("is_published")} onCheckedChange={(v) => form.setValue("is_published", !!v)} />
        Visible to enrolled members
      </label>
      <MemberAssignmentField
        value={form.watch("assigned_team_member_ids")}
        onChange={(ids) => form.setValue("assigned_team_member_ids", ids)}
        members={members}
      />
    </>
  );
}

export function AddTaskDialog({ subcategoryId, members }: { subcategoryId: string; members: EnrolledMemberOption[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<PdpTaskFormValues>({
    resolver: zodResolver(pdpTaskFormSchema),
    defaultValues: {
      subcategory_id: subcategoryId,
      title: "",
      description: "",
      is_published: true,
      assigned_team_member_ids: [],
    },
  });

  async function onSubmit(values: PdpTaskFormValues) {
    try {
      await addPdpTask(values);
      toast.success("Task added");
      setOpen(false);
      form.reset({
        subcategory_id: subcategoryId,
        title: "",
        description: "",
        is_published: true,
        assigned_team_member_ids: [],
      });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add task");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>Add task</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add task</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <Fields form={form} members={members} />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Adding..." : "Add task"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function EditTaskDialog({
  task,
  members,
}: {
  task: Tables<"pdp_tasks"> & { assignments: { team_member_id: string }[] };
  members: EnrolledMemberOption[];
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<PdpTaskFormValues>({
    resolver: zodResolver(pdpTaskFormSchema),
    defaultValues: {
      subcategory_id: task.subcategory_id,
      title: task.title,
      description: task.description ?? "",
      is_published: task.is_published,
      assigned_team_member_ids: task.assignments.map((a) => a.team_member_id),
    },
  });

  async function onSubmit(values: PdpTaskFormValues) {
    try {
      await updatePdpTask(task.id, values);
      toast.success("Task updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update task");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Edit</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit task</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <Fields form={form} members={members} />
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

export function DeleteTaskButton({ id, subcategoryId }: { id: string; subcategoryId: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleDelete() {
    if (!window.confirm("Delete this task? Any submissions for it will be deleted too.")) return;
    setIsPending(true);
    try {
      await removePdpTask(id, subcategoryId);
      toast.success("Task deleted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete task");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="destructive" size="sm" onClick={handleDelete} disabled={isPending}>
      Delete
    </Button>
  );
}
