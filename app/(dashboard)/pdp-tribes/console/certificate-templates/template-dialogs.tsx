"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  pdpCertificateTemplateFormSchema,
  PDP_CERTIFICATE_FONT_FAMILIES,
  PDP_CERTIFICATE_FONT_FAMILY_LABELS,
  type PdpCertificateTemplateFormValues,
  type PdpCertificateFontFamily,
} from "@/lib/validation/pdp-tribes";
import {
  createPdpCertificateTemplate,
  updatePdpCertificateTemplate,
  deletePdpCertificateTemplate,
} from "@/lib/actions/pdp-tribes";
import { uploadPdpCertificateTemplateFile, removePdpCertificateTemplateFile } from "@/lib/storage";
import type { Tables } from "@/lib/types/database.types";

function FontStyleFields({
  form,
  fieldPrefix,
}: {
  form: ReturnType<typeof useForm<PdpCertificateTemplateFormValues>>;
  fieldPrefix: "name" | "pdp_title";
}) {
  const familyField = `${fieldPrefix}_font_family` as const;
  const boldField = `${fieldPrefix}_bold` as const;
  const italicField = `${fieldPrefix}_italic` as const;
  const colorField = `${fieldPrefix}_color` as const;
  return (
    <div className="flex flex-wrap items-end gap-3">
      <FormItem>
        <FormLabel>Font</FormLabel>
        <Select
          value={form.watch(familyField)}
          onValueChange={(v) => form.setValue(familyField, v as PdpCertificateFontFamily)}
        >
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PDP_CERTIFICATE_FONT_FAMILIES.map((f) => (
              <SelectItem key={f} value={f}>
                {PDP_CERTIFICATE_FONT_FAMILY_LABELS[f]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormItem>
      <label className="flex items-center gap-2 pb-2 text-sm font-medium">
        <Checkbox checked={form.watch(boldField)} onCheckedChange={(v) => form.setValue(boldField, !!v)} />
        Bold
      </label>
      <label className="flex items-center gap-2 pb-2 text-sm font-medium">
        <Checkbox checked={form.watch(italicField)} onCheckedChange={(v) => form.setValue(italicField, !!v)} />
        Italic
      </label>
      <FormItem>
        <FormLabel>Color</FormLabel>
        <div className="flex items-center gap-2">
          <input
            type="color"
            className="h-9 w-9 cursor-pointer rounded border p-0.5"
            value={form.watch(colorField)}
            onChange={(e) => form.setValue(colorField, e.target.value)}
          />
          <Input
            className="w-24"
            value={form.watch(colorField)}
            onChange={(e) => form.setValue(colorField, e.target.value)}
          />
        </div>
      </FormItem>
    </div>
  );
}

function TemplateFields({
  form,
  isUploading,
  onFile,
}: {
  form: ReturnType<typeof useForm<PdpCertificateTemplateFormValues>>;
  isUploading: boolean;
  onFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  const imageUrl = form.watch("background_image_url");
  return (
    <>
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
      <FormItem>
        <FormLabel>Background image</FormLabel>
        <FormControl>
          <Input type="file" accept="image/*" onChange={onFile} disabled={isUploading} />
        </FormControl>
        {isUploading && <p className="text-muted-foreground text-xs">Uploading...</p>}
        {imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt="Template preview" className="h-40 w-auto rounded border object-cover" />
        )}
        {form.formState.errors.background_image_url && (
          <p className="text-destructive text-sm">{form.formState.errors.background_image_url.message}</p>
        )}
      </FormItem>
      <div className="grid grid-cols-2 gap-2">
        <FormField
          control={form.control}
          name="page_width"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Page width (px)</FormLabel>
              <FormControl>
                <Input type="number" value={field.value ?? ""} onChange={(e) => field.onChange(e.target.valueAsNumber)} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="page_height"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Page height (px)</FormLabel>
              <FormControl>
                <Input type="number" value={field.value ?? ""} onChange={(e) => field.onChange(e.target.valueAsNumber)} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <p className="text-muted-foreground text-xs">
        Coordinates use the image&apos;s own pixel space, measured from the top-left corner — the same as
        Canva, Figma, or Photoshop. Match page width/height to the uploaded image&apos;s actual pixel
        dimensions, then copy X/Y straight from your design tool.
      </p>
      <div className="grid grid-cols-3 gap-2">
        <FormField
          control={form.control}
          name="name_x"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Name X</FormLabel>
              <FormControl>
                <Input type="number" value={field.value ?? ""} onChange={(e) => field.onChange(e.target.valueAsNumber)} />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="name_y"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Name Y (from top)</FormLabel>
              <FormControl>
                <Input type="number" value={field.value ?? ""} onChange={(e) => field.onChange(e.target.valueAsNumber)} />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="name_font_size"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Name size</FormLabel>
              <FormControl>
                <Input type="number" value={field.value ?? ""} onChange={(e) => field.onChange(e.target.valueAsNumber)} />
              </FormControl>
            </FormItem>
          )}
        />
      </div>
      <FontStyleFields form={form} fieldPrefix="name" />
      <div className="grid grid-cols-3 gap-2">
        <FormField
          control={form.control}
          name="pdp_title_x"
          render={({ field }) => (
            <FormItem>
              <FormLabel>PDP title X</FormLabel>
              <FormControl>
                <Input type="number" value={field.value ?? ""} onChange={(e) => field.onChange(e.target.valueAsNumber)} />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="pdp_title_y"
          render={({ field }) => (
            <FormItem>
              <FormLabel>PDP title Y (from top)</FormLabel>
              <FormControl>
                <Input type="number" value={field.value ?? ""} onChange={(e) => field.onChange(e.target.valueAsNumber)} />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="pdp_title_font_size"
          render={({ field }) => (
            <FormItem>
              <FormLabel>PDP title size</FormLabel>
              <FormControl>
                <Input type="number" value={field.value ?? ""} onChange={(e) => field.onChange(e.target.valueAsNumber)} />
              </FormControl>
            </FormItem>
          )}
        />
      </div>
      <FontStyleFields form={form} fieldPrefix="pdp_title" />
      <label className="flex items-center gap-2 text-sm font-medium">
        <Checkbox checked={form.watch("is_default")} onCheckedChange={(v) => form.setValue("is_default", !!v)} />
        Use as the default template
      </label>
    </>
  );
}

export function CreateTemplateDialog() {
  const [open, setOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const router = useRouter();
  const form = useForm<PdpCertificateTemplateFormValues>({
    resolver: zodResolver(pdpCertificateTemplateFormSchema),
    defaultValues: {
      title: "",
      background_image_url: "",
      name_x: 300,
      name_y: 300,
      name_font_size: 28,
      name_font_family: "helvetica",
      name_bold: true,
      name_italic: false,
      name_color: "#1a1a1a",
      pdp_title_x: 300,
      pdp_title_y: 250,
      pdp_title_font_size: 18,
      pdp_title_font_family: "helvetica",
      pdp_title_bold: true,
      pdp_title_italic: false,
      pdp_title_color: "#1a1a1a",
      page_width: 800,
      page_height: 600,
      is_default: false,
    },
  });

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsUploading(true);
    try {
      const url = await uploadPdpCertificateTemplateFile(file);
      form.setValue("background_image_url", url, { shouldValidate: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload image");
    } finally {
      setIsUploading(false);
    }
  }

  async function onSubmit(values: PdpCertificateTemplateFormValues) {
    try {
      await createPdpCertificateTemplate(values);
      toast.success("Template added");
      setOpen(false);
      form.reset();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add template");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>Add template</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add certificate template</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <TemplateFields form={form} isUploading={isUploading} onFile={handleFile} />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting || isUploading}>
                {form.formState.isSubmitting ? "Adding..." : "Add template"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function EditTemplateDialog({ template }: { template: Tables<"pdp_certificate_templates"> }) {
  const [open, setOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const router = useRouter();
  const form = useForm<PdpCertificateTemplateFormValues>({
    resolver: zodResolver(pdpCertificateTemplateFormSchema),
    defaultValues: {
      title: template.title,
      background_image_url: template.background_image_url,
      name_x: template.name_x,
      name_y: template.name_y,
      name_font_size: template.name_font_size,
      name_font_family: template.name_font_family as PdpCertificateFontFamily,
      name_bold: template.name_bold,
      name_italic: template.name_italic,
      name_color: template.name_color,
      pdp_title_x: template.pdp_title_x,
      pdp_title_y: template.pdp_title_y,
      pdp_title_font_size: template.pdp_title_font_size,
      pdp_title_font_family: template.pdp_title_font_family as PdpCertificateFontFamily,
      pdp_title_bold: template.pdp_title_bold,
      pdp_title_italic: template.pdp_title_italic,
      pdp_title_color: template.pdp_title_color,
      page_width: template.page_width,
      page_height: template.page_height,
      is_default: template.is_default,
    },
  });

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsUploading(true);
    try {
      const previousUrl = form.getValues("background_image_url");
      const url = await uploadPdpCertificateTemplateFile(file);
      form.setValue("background_image_url", url, { shouldValidate: true });
      if (previousUrl) await removePdpCertificateTemplateFile(previousUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload image");
    } finally {
      setIsUploading(false);
    }
  }

  async function onSubmit(values: PdpCertificateTemplateFormValues) {
    try {
      await updatePdpCertificateTemplate(template.id, values);
      toast.success("Template updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update template");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Edit</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit certificate template</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <TemplateFields form={form} isUploading={isUploading} onFile={handleFile} />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting || isUploading}>
                {form.formState.isSubmitting ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteTemplateButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleDelete() {
    if (!window.confirm(`Delete "${title}"? Subcategories using it will fall back to the default/plain template.`)) return;
    setIsPending(true);
    try {
      await deletePdpCertificateTemplate(id);
      toast.success("Template deleted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete template");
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
