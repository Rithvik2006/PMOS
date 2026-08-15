import { z } from "zod";

export const teamPdpFormSchema = z.object({
  team_member_id: z.string().uuid(),
  pdp_name: z.string().trim().min(2, "PDP name is required").max(150),
  is_custom: z.boolean(),
});

export type TeamPdpFormValues = z.infer<typeof teamPdpFormSchema>;

export const teamPdpActionStepFormSchema = z.object({
  team_pdp_quarter_id: z.string().uuid(),
  step_text: z.string().trim().min(2, "Action step is required").max(500),
  kpi: z.string().trim().max(300).optional().or(z.literal("")),
  measure_of_success: z.string().trim().max(300).optional().or(z.literal("")),
  is_completed: z.boolean(),
  override_reason: z.string().trim().max(1000).optional().or(z.literal("")),
});

export type TeamPdpActionStepFormValues = z.infer<typeof teamPdpActionStepFormSchema>;

export const quarterProgressNotesFormSchema = z.object({
  team_pdp_quarter_id: z.string().uuid(),
  progress_notes: z.string().trim().max(1000).optional().or(z.literal("")),
  override_reason: z.string().trim().max(1000).optional().or(z.literal("")),
});

export type QuarterProgressNotesFormValues = z.infer<typeof quarterProgressNotesFormSchema>;
