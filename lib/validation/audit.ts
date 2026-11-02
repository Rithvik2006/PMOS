import { z } from "zod";
import { AUDIT_MODULE_KEYS } from "@/lib/audit-modules";
import { ENGAGEMENT_TYPES } from "@/lib/validation/engagement";

export const auditCycleFormSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(150),
  period: z.string().min(1, "Period is required"),
  description: z.string().trim().max(2000).nullable(),
  start_date: z.string().min(1, "Start date is required"),
  submission_deadline: z.string().min(1, "Submission deadline is required"),
});

export type AuditCycleFormValues = z.infer<typeof auditCycleFormSchema>;

export const auditRequirementFormSchema = z.object({
  audit_cycle_id: z.string().uuid(),
  module_key: z.enum(AUDIT_MODULE_KEYS),
  // Optional guidance shown to Senior Managers on what exactly this module
  // needs to contain for this cycle — not required, most cycles won't set it.
  instructions: z.string().trim().max(2000).optional().or(z.literal("")),
});

export type AuditRequirementFormValues = z.infer<typeof auditRequirementFormSchema>;

export const auditRequirementInstructionsSchema = z.object({
  id: z.string().uuid(),
  audit_cycle_id: z.string().uuid(),
  instructions: z.string().trim().max(2000).optional().or(z.literal("")),
});

export type AuditRequirementInstructionsValues = z.infer<typeof auditRequirementInstructionsSchema>;

// Engagement types a Team Leader must have logged at least once in the cycle's
// period for the Engagement module to count as complete.
export const auditRequirementEngagementTypesSchema = z.object({
  id: z.string().uuid(),
  audit_cycle_id: z.string().uuid(),
  types: z.array(z.enum(ENGAGEMENT_TYPES)).max(ENGAGEMENT_TYPES.length),
});

export type AuditRequirementEngagementTypesValues = z.infer<typeof auditRequirementEngagementTypesSchema>;

export const auditResourceFormSchema = z.object({
  audit_cycle_id: z.string().uuid(),
  title: z.string().trim().min(2, "Title is required").max(150),
  url: z.string().trim().url("Enter a valid URL").optional().or(z.literal("")),
  file_path: z.string().trim().optional().or(z.literal("")),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
});

export type AuditResourceFormValues = z.infer<typeof auditResourceFormSchema>;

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
  section_title: z.string().trim().max(150).optional().or(z.literal("")),
});

export type AuditQuestionFormValues = z.infer<typeof auditQuestionFormSchema>;

export const updateAuditQuestionFormSchema = auditQuestionFormSchema.extend({
  id: z.string().uuid(),
});

export type UpdateAuditQuestionFormValues = z.infer<typeof updateAuditQuestionFormSchema>;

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

// At most one of module_key/question_id is set per row — enforced by a DB
// check constraint too, this just mirrors it client-side. Both null means a
// whole-cycle exemption (see isCycleExemption in lib/audit-modules.ts): the
// person is relaxed from this entire audit, not just one module or question.
export const auditExemptionFormSchema = z
  .object({
    audit_cycle_id: z.string().uuid(),
    team_leader_id: z.string().uuid(),
    module_key: z.string().nullable(),
    question_id: z.string().uuid().nullable(),
    // Relaxes just this compulsory engagement type (module_key must be
    // "engagement") rather than the whole module.
    engagement_type: z.string().trim().min(1).max(100).nullable().optional(),
    reason: z.string().trim().max(500).optional().or(z.literal("")),
  })
  .refine((v) => !(v.module_key !== null && v.question_id !== null), {
    message: "At most one of module_key or question_id may be set",
    path: ["module_key"],
  })
  .refine((v) => !v.engagement_type || v.module_key === "engagement", {
    message: "An engagement type can only be relaxed under the Engagement module",
    path: ["engagement_type"],
  });

export type AuditExemptionFormValues = z.infer<typeof auditExemptionFormSchema>;

export const auditDeadlineExtensionFormSchema = z.object({
  audit_cycle_id: z.string().uuid(),
  team_leader_id: z.string().uuid(),
  // Already an ISO instant by the time it reaches the server — the dialog
  // converts the datetime-local (IST wall-clock) value via istInputToISOString.
  extended_deadline: z.string().min(1, "New deadline is required"),
  reason: z.string().trim().max(500).optional().or(z.literal("")),
});

export type AuditDeadlineExtensionFormValues = z.infer<typeof auditDeadlineExtensionFormSchema>;
