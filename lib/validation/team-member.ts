import { z } from "zod";

export const MEMBERSHIP_STATUSES = ["active", "inactive", "alumni", "on_leave"] as const;

export const teamMemberFormSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(150),
  email: z.string().trim().email("Enter a valid email address").optional().or(z.literal("")),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  membership_status: z.enum(MEMBERSHIP_STATUSES),
});

export type TeamMemberFormValues = z.infer<typeof teamMemberFormSchema>;
