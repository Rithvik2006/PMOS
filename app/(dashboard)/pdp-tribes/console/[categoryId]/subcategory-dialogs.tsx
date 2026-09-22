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
import { Switch } from "@/components/ui/switch";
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
import { pdpSubcategoryFormSchema, type PdpSubcategoryFormValues } from "@/lib/validation/pdp-tribes";
import { createPdpSubcategory, updatePdpSubcategory, deletePdpSubcategory } from "@/lib/actions/pdp-tribes";
import type { Tables } from "@/lib/types/database.types";

type SmOption = { id: string; full_name: string };
type TemplateOption = { id: string; title: string };

function SubcategoryFields({
  form,
  seniorManagers,
  templates,
}: {
  form: ReturnType<typeof useForm<PdpSubcategoryFormValues>>;
  seniorManagers: SmOption[];
  templates: TemplateOption[];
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
              <Input placeholder="e.g. Public Speaking Basics" {...field} />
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
      <FormField
        control={form.control}
        name="slots"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Slots</FormLabel>
            <FormControl>
              <Input type="number" value={field.value ?? ""} onChange={(e) => field.onChange(e.target.valueAsNumber)} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="pass_threshold_pct"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Quiz pass threshold (%)</FormLabel>
            <FormControl>
              <Input type="number" value={field.value ?? ""} onChange={(e) => field.onChange(e.target.valueAsNumber)} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormItem>
        <FormLabel>Tribe responsible override (optional — leave empty to use the category&apos;s)</FormLabel>
        <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border p-2">
          {seniorManagers.length === 0 ? (
            <p className="text-muted-foreground text-sm">No Senior Managers available.</p>
          ) : (
            seniorManagers.map((sm) => {
              const selected = form.watch("tribe_responsible_ids");
              return (
                <label key={sm.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={selected.includes(sm.id)}
                    onCheckedChange={(checked) =>
                      form.setValue(
                        "tribe_responsible_ids",
                        checked ? [...selected, sm.id] : selected.filter((id) => id !== sm.id),
                      )
                    }
                  />
                  {sm.full_name}
                </label>
              );
            })
          )}
        </div>
      </FormItem>
      <FormItem>
        <FormLabel>Certificate template (optional)</FormLabel>
        <Select
          value={form.watch("certificate_template_id") ?? ""}
          onValueChange={(v) => form.setValue("certificate_template_id", v || null)}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Use default template">
              {(v: string | null) => templates.find((t) => t.id === v)?.title ?? "Use default template"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {templates.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormItem>
      <FormItem>
        <label className="flex items-center gap-2 text-sm font-medium">
          <Switch checked={form.watch("is_published")} onCheckedChange={(v) => form.setValue("is_published", v)} />
          Slots open (visible and claimable by Junior Managers)
        </label>
      </FormItem>
    </>
  );
}

export function CreateSubcategoryDialog({
  categoryId,
  seniorManagers,
  templates,
}: {
  categoryId: string;
  seniorManagers: SmOption[];
  templates: TemplateOption[];
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<PdpSubcategoryFormValues>({
    resolver: zodResolver(pdpSubcategoryFormSchema),
    defaultValues: {
      category_id: categoryId,
      title: "",
      description: "",
      slots: 10,
      tribe_responsible_ids: [],
      pass_threshold_pct: 70,
      certificate_template_id: null,
      is_published: false,
    },
  });

  async function onSubmit(values: PdpSubcategoryFormValues) {
    try {
      await createPdpSubcategory(values);
      toast.success("Subcategory added");
      setOpen(false);
      form.reset();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add subcategory");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>Add subcategory</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add subcategory</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <SubcategoryFields form={form} seniorManagers={seniorManagers} templates={templates} />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Adding..." : "Add subcategory"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function EditSubcategoryDialog({
  subcategory,
  seniorManagers,
  templates,
}: {
  subcategory: Tables<"pdp_subcategories"> & { tribe_leaders: { user: { id: string; full_name: string } | null }[] };
  seniorManagers: SmOption[];
  templates: TemplateOption[];
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<PdpSubcategoryFormValues>({
    resolver: zodResolver(pdpSubcategoryFormSchema),
    defaultValues: {
      category_id: subcategory.category_id,
      title: subcategory.title,
      description: subcategory.description ?? "",
      slots: subcategory.slots,
      tribe_responsible_ids: subcategory.tribe_leaders.map((l) => l.user?.id).filter((id): id is string => !!id),
      pass_threshold_pct: subcategory.pass_threshold_pct,
      certificate_template_id: subcategory.certificate_template_id,
      is_published: subcategory.is_published,
    },
  });

  async function onSubmit(values: PdpSubcategoryFormValues) {
    try {
      await updatePdpSubcategory(subcategory.id, values);
      toast.success("Subcategory updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update subcategory");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Edit</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit subcategory</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <SubcategoryFields form={form} seniorManagers={seniorManagers} templates={templates} />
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

export function DeleteSubcategoryButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleDelete() {
    if (!window.confirm(`Delete "${title}"? This also deletes every enrollment, resource, check-in, and quiz question under it.`)) return;
    setIsPending(true);
    try {
      await deletePdpSubcategory(id);
      toast.success("Subcategory deleted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete subcategory");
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
