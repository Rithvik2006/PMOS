import { z } from "zod";

export const performanceParameterFormSchema = z.object({
  parameter_name: z.string().trim().min(2, "Parameter name is required").max(150),
});

export type PerformanceParameterFormValues = z.infer<typeof performanceParameterFormSchema>;

export const bulkPerformanceParameterFormSchema = z.object({
  department_ids: z.array(z.string().uuid()).min(1, "Select at least one department"),
  parameter_names: z
    .array(z.string().trim().min(2, "Parameter name is required").max(150))
    .min(1, "Add at least one parameter name"),
});

export type BulkPerformanceParameterFormValues = z.infer<typeof bulkPerformanceParameterFormSchema>;

export const performanceRecordFormSchema = z.object({
  parameter_id: z.string().uuid(),
  team_member_id: z.string().uuid(),
  week_start_date: z.string(),
  target: z.number().nullable(),
  achieved: z.number().nullable(),
  override_reason: z.string().trim().max(1000).optional().or(z.literal("")),
});

export type PerformanceRecordFormValues = z.infer<typeof performanceRecordFormSchema>;

export const weeklyTaskFormSchema = z.object({
  team_member_id: z.string().uuid(),
  week_start_date: z.string(),
  task_text: z.string().trim().min(2, "Task is required").max(300),
});

export type WeeklyTaskFormValues = z.infer<typeof weeklyTaskFormSchema>;

// One free-text comment per Junior Manager per week. Empty clears it.
export const weekCommentFormSchema = z.object({
  team_member_id: z.string().uuid(),
  week_start_date: z.string(),
  comment: z.string().trim().max(2000, "Comment is too long (max 2000 characters)"),
  // Whether the Junior Manager can read it on their own dashboard.
  visible_to_member: z.boolean().default(false),
});

export type WeekCommentFormValues = z.infer<typeof weekCommentFormSchema>;
