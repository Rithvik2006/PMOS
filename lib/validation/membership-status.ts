import { z } from "zod";

export const MEMBERSHIP_STATUS_MATRIX = ["hehp", "help", "lehp", "lelp", "na"] as const;

export const MEMBERSHIP_STATUS_LABELS: Record<(typeof MEMBERSHIP_STATUS_MATRIX)[number], string> = {
  hehp: "High Engagement + High Productivity",
  help: "High Engagement + Low Productivity",
  lehp: "Low Engagement + High Productivity",
  lelp: "Low Engagement + Low Productivity",
  na: "N/A",
};

export const membershipStatusFormSchema = z.object({
  team_member_id: z.string().uuid(),
  period: z.string(),
  status: z.enum(MEMBERSHIP_STATUS_MATRIX),
  remarks: z.string().trim().min(1, "Remarks are required").max(1000),
  // Required only when an Administrator/PM Manager/LCP overwrites a
  // Senior Manager's existing entry — enforced in the server action,
  // where we know whether a prior record exists.
  override_reason: z.string().trim().max(1000).optional().or(z.literal("")),
});

export type MembershipStatusFormValues = z.infer<typeof membershipStatusFormSchema>;
