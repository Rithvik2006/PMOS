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
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { mbIdentityFormSchema, type MbIdentityFormValues } from "@/lib/validation/mb-identity";
import { upsertMbIdentity } from "@/lib/actions/mb-identity";
import { IdentityCard } from "@/components/shared/identity-card";
import { uploadMbPictureFile } from "@/lib/storage";
import type { Tables } from "@/lib/types/database.types";

const FIELDS: { name: keyof MbIdentityFormValues; label: string; long?: boolean }[] = [
  { name: "mb_song", label: "MB Song" },
  { name: "mb_values", label: "MB Values", long: true },
  { name: "mb_goals", label: "MB Goals", long: true },
  { name: "vision", label: "Vision", long: true },
  { name: "mission", label: "Mission", long: true },
];

export function MbIdentityForm({
  existing,
  canEdit,
}: {
  existing: Tables<"mb_identity"> | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(canEdit && !existing);
  const [isUploading, setIsUploading] = useState(false);
  const form = useForm<MbIdentityFormValues>({
    resolver: zodResolver(mbIdentityFormSchema),
    defaultValues: {
      mb_name: existing?.mb_name ?? "",
      mb_song: existing?.mb_song ?? "",
      mb_values: existing?.mb_values ?? "",
      mb_goals: existing?.mb_goals ?? "",
      vision: existing?.vision ?? "",
      mission: existing?.mission ?? "",
      mb_picture_url: existing?.mb_picture_url ?? "",
    },
  });

  async function handlePictureFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsUploading(true);
    try {
      const url = await uploadMbPictureFile(file);
      form.setValue("mb_picture_url", url);
      toast.success("MB picture uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload MB picture");
    } finally {
      setIsUploading(false);
    }
  }

  async function onSubmit(values: MbIdentityFormValues) {
    try {
      await upsertMbIdentity(values);
      toast.success("MB identity saved");
      setIsEditing(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    }
  }

  if (!isEditing) {
    if (!existing) {
      return <p className="text-muted-foreground text-sm">Nothing added yet.</p>;
    }
    return (
      <IdentityCard
        name={existing.mb_name ?? "Untitled MB"}
        photoUrl={existing.mb_picture_url}
        fields={FIELDS.map(({ name, label }) => ({ label, value: existing[name] as string | null }))}
        onEdit={canEdit ? () => setIsEditing(true) : () => {}}
      />
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="mb_name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>MB Name</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="mb_picture_url"
          render={({ field }) => (
            <FormItem>
              <FormLabel>MB Picture</FormLabel>
              <FormControl>
                <Input type="file" accept="image/*" onChange={handlePictureFile} disabled={isUploading} />
              </FormControl>
              {isUploading && <p className="text-muted-foreground text-xs">Uploading…</p>}
              {!isUploading && field.value && <p className="text-xs text-success">Uploaded ✓</p>}
              <FormMessage />
            </FormItem>
          )}
        />
        {FIELDS.map(({ name, label, long }) => (
          <FormField
            key={name}
            control={form.control}
            name={name}
            render={({ field }) => (
              <FormItem>
                <FormLabel>{label}</FormLabel>
                <FormControl>{long ? <Textarea {...field} /> : <Input {...field} />}</FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ))}
        <div className="flex gap-2">
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving..." : "Save"}
          </Button>
          {existing && (
            <Button type="button" variant="ghost" onClick={() => setIsEditing(false)}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    </Form>
  );
}
