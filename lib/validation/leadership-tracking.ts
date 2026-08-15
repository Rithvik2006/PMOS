import { z } from "zod";

export const LEADERSHIP_STAGES = [1, 2, 3, 4, 5] as const;

export const leadershipTrackingFormSchema = z.object({
  team_member_id: z.string().uuid(),
  period: z.string(),
  stage: z.number().int().min(1).max(5),
  remarks: z.string().trim().min(1, "Remarks are required").max(1000),
  override_reason: z.string().trim().max(1000).optional().or(z.literal("")),
});

export type LeadershipTrackingFormValues = z.infer<typeof leadershipTrackingFormSchema>;
