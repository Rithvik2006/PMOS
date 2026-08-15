"use client";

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
import type { Tables } from "@/lib/types/database.types";

const FIELDS: { name: keyof TeamBuildingFormValues; label: string }[] = [
  { name: "team_name", label: "Team Name" },
  { name: "team_song", label: "Team Song" },
  { name: "team_values", label: "Team Values" },
  { name: "team_goals", label: "Team Goals" },
  { name: "vision", label: "Vision" },
  { name: "mission", label: "Mission" },
  { name: "team_picture_url", label: "Team Picture URL" },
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

  async function onSubmit(values: TeamBuildingFormValues) {
    try {
      await upsertTeamBuilding(values);
      toast.success("Team profile saved");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? "Saving..." : "Save"}
        </Button>
      </form>
    </Form>
  );
}
