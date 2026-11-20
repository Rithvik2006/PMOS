"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { FileLink } from "@/components/shared/file-link";
import { applicationResourceFormSchema, type ApplicationResourceFormValues } from "@/lib/validation/applications";
import { addResource, removeResource } from "@/lib/actions/applications";
import { uploadApplicationResourceFile, getApplicationFileUrl } from "@/lib/storage";
import type { Tables } from "@/lib/types/database.types";

function AddResourceDialog({ applicationId }: { applicationId: string }) {
  const [open, setOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const router = useRouter();
  const form = useForm<ApplicationResourceFormValues>({
    resolver: zodResolver(applicationResourceFormSchema),
    defaultValues: { application_id: applicationId, title: "", url: "", file_path: "", description: "" },
  });

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsUploading(true);
    try {
      const path = await uploadApplicationResourceFile(applicationId, file);
      form.setValue("file_path", path);
      toast.success("File uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload file");
    } finally {
      setIsUploading(false);
    }
  }

  async function onSubmit(values: ApplicationResourceFormValues) {
    try {
      await addResource(values);
      toast.success("Resource added");
      form.reset({ application_id: applicationId, title: "", url: "", file_path: "", description: "" });
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add resource");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>Add resource</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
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
              name="url"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Link (optional)</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="https://..." />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="file_path"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Attach a file (optional)</FormLabel>
                  <FormControl>
                    <Input type="file" onChange={handleFile} disabled={isUploading} />
                  </FormControl>
                  {isUploading && <p className="text-muted-foreground text-xs">Uploading…</p>}
                  {!isUploading && field.value && <p className="text-success text-xs">Uploaded ✓</p>}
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
                    <Textarea {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Adding..." : "Add"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function RemoveResourceButton({ id, applicationId }: { id: string; applicationId: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      await removeResource(id, applicationId);
      toast.success("Resource removed");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={handleClick} disabled={isPending}>
      Remove
    </Button>
  );
}

export function ApplicationResources({
  applicationId,
  resources,
  canManage,
  resolveUrl = getApplicationFileUrl,
}: {
  applicationId: string;
  resources: Tables<"application_resources">[];
  canManage: boolean;
  resolveUrl?: (path: string) => Promise<{ url: string | null; error: string | null }>;
}) {
  if (resources.length === 0 && !canManage) return null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Resources</CardTitle>
        {canManage && <AddResourceDialog applicationId={applicationId} />}
      </CardHeader>
      <CardContent className="space-y-3">
        {resources.length === 0 ? (
          <p className="text-muted-foreground text-sm">No resources added yet.</p>
        ) : (
          resources.map((r) => (
            <div key={r.id} className="flex items-start justify-between gap-4 rounded-md border p-3">
              <div className="space-y-1">
                <p className="text-sm font-medium">{r.title}</p>
                {r.description && <p className="text-muted-foreground text-xs">{r.description}</p>}
                <div className="flex flex-wrap gap-3">
                  {r.url && (
                    <a href={r.url} target="_blank" rel="noreferrer" className="text-primary text-sm hover:underline">
                      Open link
                    </a>
                  )}
                  {r.file_path && <FileLink path={r.file_path} label="Open file" resolveUrl={resolveUrl} />}
                </div>
              </div>
              {canManage && <RemoveResourceButton id={r.id} applicationId={applicationId} />}
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
