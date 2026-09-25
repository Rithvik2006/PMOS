import { z } from "zod";

// Points can be positive (reward) or negative (penalty), never zero.
const pointsSchema = z.coerce
  .number({ message: "Enter a number" })
  .int("Whole numbers only")
  .refine((n) => n !== 0, "Points can't be 0")
  .refine((n) => Math.abs(n) <= 1000, "Keep it between -1000 and 1000");

export const smPointRuleFormSchema = z.object({
  name: z.string().trim().min(2, "Give the rule a name").max(120),
  points: pointsSchema,
});

export type SmPointRuleFormValues = z.input<typeof smPointRuleFormSchema>;

export const smAwardPointsFormSchema = z.object({
  team_member_ids: z.array(z.string().uuid()).min(1, "Pick at least one Junior Manager"),
  rule_id: z.string().uuid().nullable(),
  // Used when no rule is picked (a one-off), or ignored when a rule is.
  label: z.string().trim().max(120).optional().or(z.literal("")),
  points: pointsSchema.optional(),
  note: z.string().trim().max(300).optional().or(z.literal("")),
  awarded_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
});

export type SmAwardPointsFormValues = z.input<typeof smAwardPointsFormSchema>;
