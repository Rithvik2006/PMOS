"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { pdpResourceFormSchema, type PdpResourceFormValues, type PdpResourceType } from "@/lib/validation/pdp-tribes";
import { addPdpResource, removePdpResource } from "@/lib/actions/pdp-tribes";
import { uploadPdpResourceFile, removePdpResourceFile } from "@/lib/storage";

const RESOURCE_TYPE_LABELS: Record<PdpResourceType, string> = {
  file: "File upload",
  link: "Link",
};

export function AddResourceDialog({ subcategoryId }: { subcategoryId: string }) {
  const [open, setOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const router = useRouter();
  const form = useForm<PdpResourceFormValues>({
    resolver: zodResolver(pdpResourceFormSchema),
    defaultValues: { subcategory_id: subcategoryId, title: "", description: "", resource_type: "file", file_key: "", url: "" },
  });

  const resourceType = form.watch("resource_type");

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsUploading(true);
    try {
      const key = await uploadPdpResourceFile(subcategoryId, file);
      form.setValue("file_key", key, { shouldValidate: true });
      toast.success("File uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload file");
    } finally {
      setIsUploading(false);
    }
  }

  async function onSubmit(values: PdpResourceFormValues) {
    try {
      await addPdpResource(values);
      toast.success("Resource added");
      setOpen(false);
      form.reset({ subcategory_id: subcategoryId, title: "", description: "", resource_type: "file", file_key: "", url: "" });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add resource");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>Add resource</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add resource</DialogTitle>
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
            <FormItem>
              <FormLabel>Type</FormLabel>
              <Select
                value={resourceType}
                onValueChange={(v) => v && form.setValue("resource_type", v as PdpResourceType)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>{(v: string | null) => RESOURCE_TYPE_LABELS[(v ?? "file") as PdpResourceType]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {(["file", "link"] as const).map((t) => (
                    <SelectItem key={t} value={t}>
                      {RESOURCE_TYPE_LABELS[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormItem>
            {resourceType === "file" ? (
              <FormItem>
                <FormLabel>File</FormLabel>
                <FormControl>
                  <Input type="file" onChange={handleFile} disabled={isUploading} />
                </FormControl>
                {isUploading && <p className="text-muted-foreground text-xs">Uploading...</p>}
                {form.formState.errors.file_key && (
                  <p className="text-destructive text-sm">{form.formState.errors.file_key.message}</p>
                )}
              </FormItem>
            ) : (
              <FormField
                control={form.control}
                name="url"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>URL</FormLabel>
                    <FormControl>
                      <Input placeholder="https://..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting || isUploading}>
                {form.formState.isSubmitting ? "Adding..." : "Add resource"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteResourceButton({
  id,
  subcategoryId,
  resourceType,
  fileKey,
  title,
}: {
  id: string;
  subcategoryId: string;
  resourceType: PdpResourceType;
  fileKey: string | null;
  title: string;
}) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleDelete() {
    if (!window.confirm(`Delete "${title}"?`)) return;
    setIsPending(true);
    try {
      await removePdpResource(id, subcategoryId);
      if (resourceType === "file" && fileKey) await removePdpResourceFile(subcategoryId, fileKey);
      toast.success("Resource deleted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete resource");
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
