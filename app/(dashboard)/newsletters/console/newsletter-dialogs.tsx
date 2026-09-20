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
import { newsletterFormSchema, type NewsletterFormValues } from "@/lib/validation/newsletter";
import { createNewsletter, updateNewsletter, deleteNewsletter } from "@/lib/actions/newsletters";
import {
  uploadNewsletterThumbnailFile,
  removeNewsletterThumbnailFile,
  uploadNewsletterPdfFile,
  removeNewsletterPdfFile,
} from "@/lib/storage";
import type { Tables } from "@/lib/types/database.types";

// issue_month is stored as the first of the month (date column) — the form
// works with the native <input type="month"> value ("YYYY-MM") and converts
// at the boundary.
function monthInputValue(issueMonth: string) {
  return issueMonth.slice(0, 7);
}
function monthInputToDate(monthValue: string) {
  return `${monthValue}-01`;
}

function NewsletterFormFields({
  form,
  departments,
  thumbnailUploading,
  pdfUploading,
  onThumbnailFile,
  onPdfFile,
}: {
  form: ReturnType<typeof useForm<NewsletterFormValues>>;
  departments: Tables<"departments">[];
  thumbnailUploading: boolean;
  pdfUploading: boolean;
  onThumbnailFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onPdfFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  const thumbnailUrl = form.watch("thumbnail_url");
  const pdfUrl = form.watch("pdf_url");

  return (
    <>
      <FormField
        control={form.control}
        name="title"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Title</FormLabel>
            <FormControl>
              <Input placeholder="e.g. September Newsletter" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormItem>
        <FormLabel>Department</FormLabel>
        <Select
          value={form.watch("department_id") || ""}
          onValueChange={(v) => v && form.setValue("department_id", v, { shouldValidate: true })}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select department">
              {(v: string | null) => departments.find((d) => d.id === v)?.name ?? "Select department"}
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
        {form.formState.errors.department_id && (
          <p className="text-destructive text-sm">{form.formState.errors.department_id.message}</p>
        )}
      </FormItem>
      <FormItem>
        <FormLabel>Month</FormLabel>
        <FormControl>
          <Input
            type="month"
            value={form.watch("issue_month") ? monthInputValue(form.watch("issue_month")) : ""}
            onChange={(e) => form.setValue("issue_month", monthInputToDate(e.target.value), { shouldValidate: true })}
          />
        </FormControl>
        {form.formState.errors.issue_month && (
          <p className="text-destructive text-sm">{form.formState.errors.issue_month.message}</p>
        )}
      </FormItem>
      <FormItem>
        <FormLabel>Thumbnail (A4-ish image)</FormLabel>
        <FormControl>
          <Input type="file" accept="image/*" onChange={onThumbnailFile} disabled={thumbnailUploading} />
        </FormControl>
        {thumbnailUploading && <p className="text-muted-foreground text-xs">Uploading...</p>}
        {thumbnailUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumbnailUrl} alt="Thumbnail preview" className="h-32 w-auto rounded border object-cover" />
        )}
        {form.formState.errors.thumbnail_url && (
          <p className="text-destructive text-sm">{form.formState.errors.thumbnail_url.message}</p>
        )}
      </FormItem>
      <FormItem>
        <FormLabel>Newsletter file (PDF/document)</FormLabel>
        <FormControl>
          <Input type="file" accept=".pdf,.doc,.docx" onChange={onPdfFile} disabled={pdfUploading} />
        </FormControl>
        {pdfUploading && <p className="text-muted-foreground text-xs">Uploading...</p>}
        {pdfUrl && (
          <a href={pdfUrl} target="_blank" rel="noreferrer" className="text-primary text-sm hover:underline">
            Current file
          </a>
        )}
        {form.formState.errors.pdf_url && (
          <p className="text-destructive text-sm">{form.formState.errors.pdf_url.message}</p>
        )}
      </FormItem>
    </>
  );
}

export function CreateNewsletterDialog({ departments }: { departments: Tables<"departments">[] }) {
  const [open, setOpen] = useState(false);
  const [thumbnailUploading, setThumbnailUploading] = useState(false);
  const [pdfUploading, setPdfUploading] = useState(false);
  const router = useRouter();
  const form = useForm<NewsletterFormValues>({
    resolver: zodResolver(newsletterFormSchema),
    defaultValues: { department_id: "", title: "", issue_month: "", thumbnail_url: "", pdf_url: "" },
  });

  async function handleThumbnailFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setThumbnailUploading(true);
    try {
      const url = await uploadNewsletterThumbnailFile(file);
      form.setValue("thumbnail_url", url, { shouldValidate: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload thumbnail");
    } finally {
      setThumbnailUploading(false);
    }
  }

  async function handlePdfFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPdfUploading(true);
    try {
      const url = await uploadNewsletterPdfFile(file);
      form.setValue("pdf_url", url, { shouldValidate: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload file");
    } finally {
      setPdfUploading(false);
    }
  }

  async function onSubmit(values: NewsletterFormValues) {
    try {
      await createNewsletter(values);
      toast.success("Newsletter added");
      setOpen(false);
      form.reset();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add newsletter");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>Add newsletter</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add newsletter</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <NewsletterFormFields
              form={form}
              departments={departments}
              thumbnailUploading={thumbnailUploading}
              pdfUploading={pdfUploading}
              onThumbnailFile={handleThumbnailFile}
              onPdfFile={handlePdfFile}
            />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting || thumbnailUploading || pdfUploading}>
                {form.formState.isSubmitting ? "Adding..." : "Add newsletter"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function EditNewsletterDialog({
  newsletter,
  departments,
}: {
  newsletter: Tables<"newsletters">;
  departments: Tables<"departments">[];
}) {
  const [open, setOpen] = useState(false);
  const [thumbnailUploading, setThumbnailUploading] = useState(false);
  const [pdfUploading, setPdfUploading] = useState(false);
  const router = useRouter();
  const form = useForm<NewsletterFormValues>({
    resolver: zodResolver(newsletterFormSchema),
    defaultValues: {
      department_id: newsletter.department_id,
      title: newsletter.title,
      issue_month: newsletter.issue_month,
      thumbnail_url: newsletter.thumbnail_url,
      pdf_url: newsletter.pdf_url,
    },
  });

  async function handleThumbnailFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setThumbnailUploading(true);
    try {
      const previousUrl = form.getValues("thumbnail_url");
      const url = await uploadNewsletterThumbnailFile(file);
      form.setValue("thumbnail_url", url, { shouldValidate: true });
      if (previousUrl) await removeNewsletterThumbnailFile(previousUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload thumbnail");
    } finally {
      setThumbnailUploading(false);
    }
  }

  async function handlePdfFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPdfUploading(true);
    try {
      const previousUrl = form.getValues("pdf_url");
      const url = await uploadNewsletterPdfFile(file);
      form.setValue("pdf_url", url, { shouldValidate: true });
      if (previousUrl) await removeNewsletterPdfFile(previousUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload file");
    } finally {
      setPdfUploading(false);
    }
  }

  async function onSubmit(values: NewsletterFormValues) {
    try {
      await updateNewsletter(newsletter.id, values);
      toast.success("Newsletter updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update newsletter");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Edit</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit newsletter</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <NewsletterFormFields
              form={form}
              departments={departments}
              thumbnailUploading={thumbnailUploading}
              pdfUploading={pdfUploading}
              onThumbnailFile={handleThumbnailFile}
              onPdfFile={handlePdfFile}
            />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting || thumbnailUploading || pdfUploading}>
                {form.formState.isSubmitting ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteNewsletterButton({
  id,
  title,
  thumbnailUrl,
  pdfUrl,
}: {
  id: string;
  title: string;
  thumbnailUrl: string;
  pdfUrl: string;
}) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleDelete() {
    if (!window.confirm(`Delete "${title}"? This removes it from the public page immediately.`)) return;
    setIsPending(true);
    try {
      await deleteNewsletter(id);
      await Promise.all([removeNewsletterThumbnailFile(thumbnailUrl), removeNewsletterPdfFile(pdfUrl)]);
      toast.success("Newsletter deleted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete newsletter");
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
