import { z } from "zod";

export const SM_PERIOD_TYPES = ["monthly", "weekly"] as const;
export type SmPeriodType = (typeof SM_PERIOD_TYPES)[number];

export const smTaskFormSchema = z.object({
  senior_manager_id: z.string().uuid(),
  task_text: z.string().trim().min(1, "Task is required").max(2000),
  period_type: z.enum(SM_PERIOD_TYPES),
  period_date: z.string().min(1),
});

export type SmTaskFormValues = z.infer<typeof smTaskFormSchema>;

export const smTvaFormSchema = z.object({
  senior_manager_id: z.string().uuid(),
  parameter_name: z.string().trim().min(1, "Parameter name is required").max(150),
  period_type: z.enum(SM_PERIOD_TYPES),
  period_date: z.string().min(1),
  target: z.number().nullable(),
  achieved: z.number().nullable(),
});

export type SmTvaFormValues = z.infer<typeof smTvaFormSchema>;
