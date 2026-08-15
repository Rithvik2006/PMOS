import { z } from "zod";

export const strikeFormSchema = z
  .object({
    subject_type: z.enum(["jm", "sm"]),
    team_member_id: z.string().uuid().optional(),
    user_id: z.string().uuid().optional(),
    reason: z.string().trim().min(1, "A reason is required").max(1000),
  })
  .refine((v) => (v.subject_type === "jm" ? !!v.team_member_id : !!v.user_id), {
    message: "Select who this strike is for",
    path: ["team_member_id"],
  });

export type StrikeFormValues = z.infer<typeof strikeFormSchema>;

export function strikeCountBadgeVariant(count: number): "success" | "warning" | "destructive" {
  if (count === 0) return "success";
  if (count <= 2) return "warning";
  return "destructive";
}
