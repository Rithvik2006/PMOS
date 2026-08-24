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
import { auditResourceFormSchema, type AuditResourceFormValues } from "@/lib/validation/audit";
import { addAuditResource, updateAuditResource, removeAuditResource } from "@/lib/actions/audit-resources";
import { uploadAuditResourceFile, getAuditFileUrl } from "@/lib/storage";
import type { Tables } from "@/lib/types/database.types";

function ResourceDialog({
  cycleId,
  resource,
  trigger,
}: {
  cycleId: string;
  resource?: Tables<"audit_cycle_resources">;
  trigger: React.ReactElement;
}) {
  const isEditing = !!resource;
  const [open, setOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const router = useRouter();
  const form = useForm<AuditResourceFormValues>({
    resolver: zodResolver(auditResourceFormSchema),
    defaultValues: {
      audit_cycle_id: cycleId,
      title: resource?.title ?? "",
      url: resource?.url ?? "",
      file_path: resource?.file_path ?? "",
      description: resource?.description ?? "",
    },
  });

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsUploading(true);
    try {
      const path = await uploadAuditResourceFile(cycleId, file);
      form.setValue("file_path", path);
      toast.success("File uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload file");
    } finally {
      setIsUploading(false);
    }
  }

  async function onSubmit(values: AuditResourceFormValues) {
    try {
      if (resource) {
        await updateAuditResource(resource.id, values);
        toast.success("Resource updated");
      } else {
        await addAuditResource(values);
        toast.success("Resource added");
        form.reset({ audit_cycle_id: cycleId, title: "", url: "", file_path: "", description: "" });
      }
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save resource");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit resource" : "Add resource"}</DialogTitle>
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
                  {!isUploading && field.value && <p className="text-xs text-success">Uploaded ✓</p>}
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
                {form.formState.isSubmitting ? "Saving..." : isEditing ? "Save changes" : "Add"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function RemoveResourceButton({ id, cycleId }: { id: string; cycleId: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      await removeAuditResource(id, cycleId);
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

export function AuditResources({
  cycleId,
  resources,
  canManage,
}: {
  cycleId: string;
  resources: Tables<"audit_cycle_resources">[];
  canManage: boolean;
}) {
  if (resources.length === 0 && !canManage) return null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Resources</CardTitle>
        {canManage && (
          <ResourceDialog
            cycleId={cycleId}
            trigger={
              <Button variant="outline" size="sm">
                Add resource
              </Button>
            }
          />
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {resources.length === 0 ? (
          <p className="text-sm text-muted-foreground">No resources added yet.</p>
        ) : (
          resources.map((r) => (
            <div key={r.id} className="flex items-start justify-between gap-4 rounded-md border p-3">
              <div className="space-y-1">
                <p className="text-sm font-medium">{r.title}</p>
                {r.description && <p className="text-muted-foreground text-xs">{r.description}</p>}
                <div className="flex flex-wrap gap-3">
                  {r.url && (
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary text-sm hover:underline"
                    >
                      Open link
                    </a>
                  )}
                  {r.file_path && (
                    <FileLink path={r.file_path} label="Open file" resolveUrl={getAuditFileUrl} />
                  )}
                </div>
              </div>
              {canManage && (
                <div className="flex items-center gap-1">
                  <ResourceDialog
                    cycleId={cycleId}
                    resource={r}
                    trigger={
                      <Button variant="ghost" size="sm">
                        Edit
                      </Button>
                    }
                  />
                  <RemoveResourceButton id={r.id} cycleId={cycleId} />
                </div>
              )}
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
