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
import { pdpCategoryFormSchema, type PdpCategoryFormValues } from "@/lib/validation/pdp-tribes";
import { createPdpCategory, updatePdpCategory, deletePdpCategory } from "@/lib/actions/pdp-tribes";
import type { Tables } from "@/lib/types/database.types";

type SmOption = { id: string; full_name: string };

function TribeResponsibleField({
  value,
  onChange,
  seniorManagers,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  seniorManagers: SmOption[];
}) {
  return (
    <FormItem>
      <FormLabel>Tribe responsible (one or more Senior Managers)</FormLabel>
      <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border p-2">
        {seniorManagers.length === 0 ? (
          <p className="text-muted-foreground text-sm">No Senior Managers available.</p>
        ) : (
          seniorManagers.map((sm) => (
            <label key={sm.id} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={value.includes(sm.id)}
                onCheckedChange={(checked) =>
                  onChange(checked ? [...value, sm.id] : value.filter((id) => id !== sm.id))
                }
              />
              {sm.full_name}
            </label>
          ))
        )}
      </div>
    </FormItem>
  );
}

export function CreateCategoryDialog({ seniorManagers }: { seniorManagers: SmOption[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<PdpCategoryFormValues>({
    resolver: zodResolver(pdpCategoryFormSchema),
    defaultValues: { title: "", description: "", tribe_responsible_ids: [], is_published: false },
  });

  async function onSubmit(values: PdpCategoryFormValues) {
    try {
      await createPdpCategory(values);
      toast.success("Category added");
      setOpen(false);
      form.reset();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add category");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>Add category</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add category</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Title</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Communication" {...field} />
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
                    <Textarea rows={2} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <TribeResponsibleField
              value={form.watch("tribe_responsible_ids")}
              onChange={(ids) => form.setValue("tribe_responsible_ids", ids)}
              seniorManagers={seniorManagers}
            />
            <FormItem>
              <label className="flex items-center gap-2 text-sm font-medium">
                <Checkbox
                  checked={form.watch("is_published")}
                  onCheckedChange={(v) => form.setValue("is_published", !!v)}
                />
                Published (visible to Junior Managers)
              </label>
            </FormItem>
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Adding..." : "Add category"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function EditCategoryDialog({
  category,
  seniorManagers,
}: {
  category: Tables<"pdp_categories"> & { tribe_leaders: { user: { id: string; full_name: string } | null }[] };
  seniorManagers: SmOption[];
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<PdpCategoryFormValues>({
    resolver: zodResolver(pdpCategoryFormSchema),
    defaultValues: {
      title: category.title,
      description: category.description ?? "",
      tribe_responsible_ids: category.tribe_leaders.map((l) => l.user?.id).filter((id): id is string => !!id),
      is_published: category.is_published,
    },
  });

  async function onSubmit(values: PdpCategoryFormValues) {
    try {
      await updatePdpCategory(category.id, values);
      toast.success("Category updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update category");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Edit</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit category</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Title</FormLabel>
                  <FormControl>
                    <Input {...field} />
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
                    <Textarea rows={2} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <TribeResponsibleField
              value={form.watch("tribe_responsible_ids")}
              onChange={(ids) => form.setValue("tribe_responsible_ids", ids)}
              seniorManagers={seniorManagers}
            />
            <FormItem>
              <label className="flex items-center gap-2 text-sm font-medium">
                <Checkbox
                  checked={form.watch("is_published")}
                  onCheckedChange={(v) => form.setValue("is_published", !!v)}
                />
                Published (visible to Junior Managers)
              </label>
            </FormItem>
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

export function DeleteCategoryButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleDelete() {
    if (!window.confirm(`Delete "${title}"? This also deletes every subcategory, enrollment, and resource under it.`)) return;
    setIsPending(true);
    try {
      await deletePdpCategory(id);
      toast.success("Category deleted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete category");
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
