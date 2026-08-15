import { z } from "zod";
import { AUDIT_MODULE_KEYS } from "@/lib/audit-modules";

export const auditCycleFormSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(150),
  period: z.string().min(1, "Period is required"),
  description: z.string().trim().max(2000).nullable(),
  start_date: z.string().min(1, "Start date is required"),
  submission_deadline: z.string().min(1, "Submission deadline is required"),
  correction_window_start: z.string().nullable(),
  correction_window_end: z.string().nullable(),
});

export type AuditCycleFormValues = z.infer<typeof auditCycleFormSchema>;

export const auditRequirementFormSchema = z.object({
  audit_cycle_id: z.string().uuid(),
  module_key: z.enum(AUDIT_MODULE_KEYS),
});

export type AuditRequirementFormValues = z.infer<typeof auditRequirementFormSchema>;

export const auditQuestionTypeEnum = z.enum([
  "short_answer",
  "long_answer",
  "number",
  "dropdown",
  "multiple_choice",
  "checkbox",
  "file_upload",
]);

export const auditQuestionFormSchema = z.object({
  audit_cycle_id: z.string().uuid(),
  question_text: z.string().trim().min(2, "Question text is required").max(1000),
  question_type: auditQuestionTypeEnum,
  options: z.array(z.string().trim().min(1)).nullable(),
  is_required: z.boolean(),
  question_order: z.number().int(),
});

export type AuditQuestionFormValues = z.infer<typeof auditQuestionFormSchema>;

export const AUDIT_QUESTION_TYPE_LABELS: Record<z.infer<typeof auditQuestionTypeEnum>, string> = {
  short_answer: "Short answer",
  long_answer: "Long answer",
  number: "Number",
  dropdown: "Dropdown",
  multiple_choice: "Multiple choice",
  checkbox: "Checkbox",
  file_upload: "File upload",
};

export const QUESTION_TYPES_WITH_OPTIONS = new Set(["dropdown", "multiple_choice", "checkbox"]);
