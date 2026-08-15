import { z } from "zod";

export const teamBuildingFormSchema = z.object({
  team_name: z.string().trim().max(150).optional().or(z.literal("")),
  team_song: z.string().trim().max(300).optional().or(z.literal("")),
  team_values: z.string().trim().max(1000).optional().or(z.literal("")),
  team_goals: z.string().trim().max(1000).optional().or(z.literal("")),
  vision: z.string().trim().max(1000).optional().or(z.literal("")),
  mission: z.string().trim().max(1000).optional().or(z.literal("")),
  team_picture_url: z.string().trim().url("Enter a valid URL").optional().or(z.literal("")),
  team_id: z.string().uuid().optional(),
  override_reason: z.string().trim().max(1000).optional().or(z.literal("")),
});

export type TeamBuildingFormValues = z.infer<typeof teamBuildingFormSchema>;
