import { z } from "zod";

export const lecPhaseFormSchema = z.object({
  department_id: z.string().uuid(),
  phase_name: z.string().trim().min(2, "Phase name is required").max(150),
  phase_order: z.number().int().min(0).max(999),
  vp_mb_instructions: z.string().trim().max(2000).optional().or(z.literal("")),
  tl_gb_instructions: z.string().trim().max(2000).optional().or(z.literal("")),
  instructions: z.string().trim().max(2000).optional().or(z.literal("")),
  resources: z.string().trim().max(2000).optional().or(z.literal("")),
});

export type LecPhaseFormValues = z.infer<typeof lecPhaseFormSchema>;
