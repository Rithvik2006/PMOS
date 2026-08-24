"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { teamBuildingFormSchema, type TeamBuildingFormValues } from "@/lib/validation/team-building";
import { upsertTeamBuilding } from "@/lib/actions/team-building";
import { OverrideReasonField } from "@/components/shared/override-reason-field";
import { IdentityCard } from "@/components/shared/identity-card";
import { uploadTeamPhotoFile } from "@/lib/storage";
import type { Tables } from "@/lib/types/database.types";

const DISPLAY_FIELD_NAMES = ["team_song", "team_values", "team_goals", "vision", "mission"] as const;

const FIELDS: { name: (typeof DISPLAY_FIELD_NAMES)[number]; label: string }[] = [
  { name: "team_song", label: "Team Song" },
  { name: "team_values", label: "Team Values" },
  { name: "team_goals", label: "Team Goals" },
  { name: "vision", label: "Vision" },
  { name: "mission", label: "Mission" },
];

export function TeamBuildingForm({
  existing,
  teamId,
  isOverride = false,
}: {
  existing: Tables<"team_building"> | null;
  teamId?: string;
  isOverride?: boolean;
}) {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(!existing);
  const [isUploading, setIsUploading] = useState(false);
  const resolvedTeamId = teamId ?? existing?.team_id;
  const form = useForm<TeamBuildingFormValues>({
    resolver: zodResolver(teamBuildingFormSchema),
    defaultValues: {
      team_name: existing?.team_name ?? "",
      team_song: existing?.team_song ?? "",
      team_values: existing?.team_values ?? "",
      team_goals: existing?.team_goals ?? "",
      vision: existing?.vision ?? "",
      mission: existing?.mission ?? "",
      team_picture_url: existing?.team_picture_url ?? "",
      team_id: teamId,
      override_reason: "",
    },
  });

  async function handlePictureFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !resolvedTeamId) return;
    setIsUploading(true);
    try {
      const url = await uploadTeamPhotoFile(resolvedTeamId, file);
      form.setValue("team_picture_url", url);
      toast.success("Team picture uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload team picture");
    } finally {
      setIsUploading(false);
    }
  }

  async function onSubmit(values: TeamBuildingFormValues) {
    try {
      await upsertTeamBuilding(values);
      toast.success("Team profile saved");
      setIsEditing(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    }
  }

  if (!isEditing && existing) {
    return (
      <IdentityCard
        name={existing.team_name ?? "Untitled Team"}
        photoUrl={existing.team_picture_url}
        fields={FIELDS.map(({ name, label }) => ({ label, value: existing[name] as string | null }))}
        onEdit={() => setIsEditing(true)}
      />
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="team_name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Team Name</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="team_picture_url"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Team Picture</FormLabel>
              <FormControl>
                <Input type="file" accept="image/*" onChange={handlePictureFile} disabled={isUploading} />
              </FormControl>
              {isUploading && <p className="text-muted-foreground text-xs">Uploading…</p>}
              {!isUploading && field.value && <p className="text-xs text-success">Uploaded ✓</p>}
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {FIELDS.map(({ name, label }) => (
            <FormField
              key={name}
              control={form.control}
              name={name}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{label}</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ))}
        </div>
        <OverrideReasonField control={form.control} name="override_reason" visible={isOverride && !!existing} />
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
