import { z } from "zod";

export const PDP_STATUSES = ["not_started", "ongoing", "completed", "on_hold"] as const;

export const PREDEFINED_PDPS = [
  "Communication",
  "Time Management",
  "Public Speaking",
  "Delegation",
  "Conflict Resolution",
  "Strategic Thinking",
  "Team Building",
  "Emotional Intelligence",
  "Networking",
  "Adaptability",
] as const;

export const personalPdpFormSchema = z.object({
  pdp_name: z.string().trim().min(2, "PDP name is required").max(150),
  is_custom: z.boolean(),
  description: z.string().trim().max(1000).optional().or(z.literal("")),
  action_steps: z.string().trim().max(1000).optional().or(z.literal("")),
  status: z.enum(PDP_STATUSES),
  target_date: z.string().optional().or(z.literal("")),
  completion_percentage: z.number().int().min(0).max(100),
  override_reason: z.string().trim().max(1000).optional().or(z.literal("")),
});

export type PersonalPdpFormValues = z.infer<typeof personalPdpFormSchema>;
