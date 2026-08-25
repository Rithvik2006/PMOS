import { z } from "zod";

export const auditReviewFormSchema = z.object({
  result: z.enum(["pass", "fail"]),
  remarks: z.string().trim().max(2000).nullable(),
});

export type AuditReviewFormValues = z.infer<typeof auditReviewFormSchema>;

export const correctionWindowFormSchema = z
  .object({
    correction_window_start: z.string().min(1, "Start date/time is required"),
    correction_window_end: z.string().min(1, "Deadline date/time is required"),
  })
  .refine((v) => new Date(v.correction_window_end) > new Date(v.correction_window_start), {
    message: "The deadline must be after the start",
    path: ["correction_window_end"],
  });

export type CorrectionWindowFormValues = z.infer<typeof correctionWindowFormSchema>;

export const failNoSubmissionFormSchema = z.object({
  remarks: z.string().trim().max(2000).nullable(),
  immediate: z.boolean(),
});

export type FailNoSubmissionFormValues = z.infer<typeof failNoSubmissionFormSchema>;
