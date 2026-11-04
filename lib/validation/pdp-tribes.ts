import { z } from "zod";
import { MEETING_ATTENDANCE_STATUSES } from "@/lib/validation/engagement";

export const pdpCategoryFormSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(150),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  tribe_responsible_ids: z.array(z.string().uuid()),
  is_published: z.boolean(),
});
export type PdpCategoryFormValues = z.infer<typeof pdpCategoryFormSchema>;

export const pdpSubcategoryFormSchema = z.object({
  category_id: z.string().uuid(),
  title: z.string().trim().min(1, "Title is required").max(150),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  slots: z.number().int().min(1, "At least 1 slot is required"),
  tribe_responsible_ids: z.array(z.string().uuid()),
  pass_threshold_pct: z.number().min(0).max(100),
  certificate_template_id: z.string().uuid().nullable(),
  is_published: z.boolean(),
});
export type PdpSubcategoryFormValues = z.infer<typeof pdpSubcategoryFormSchema>;

export const PDP_RESOURCE_TYPES = ["file", "link"] as const;
export type PdpResourceType = (typeof PDP_RESOURCE_TYPES)[number];

export const pdpResourceFormSchema = z
  .object({
    subcategory_id: z.string().uuid(),
    title: z.string().trim().min(1, "Title is required").max(150),
    description: z.string().trim().max(2000).optional().or(z.literal("")),
    resource_type: z.enum(PDP_RESOURCE_TYPES),
    file_key: z.string().trim().optional().or(z.literal("")),
    url: z.string().trim().url("Enter a valid URL").optional().or(z.literal("")),
  })
  .refine((v) => (v.resource_type === "file" ? !!v.file_key : true), {
    message: "Upload a file",
    path: ["file_key"],
  })
  .refine((v) => (v.resource_type === "link" ? !!v.url : true), {
    message: "Enter a URL",
    path: ["url"],
  });
export type PdpResourceFormValues = z.infer<typeof pdpResourceFormSchema>;

export const pdpCheckinQuestionFormSchema = z.object({
  subcategory_id: z.string().uuid(),
  question_text: z.string().trim().min(1, "Question text is required").max(500),
  help_text: z.string().trim().max(500).optional().or(z.literal("")),
  is_published: z.boolean(),
  assigned_team_member_ids: z.array(z.string().uuid()),
});
export type PdpCheckinQuestionFormValues = z.infer<typeof pdpCheckinQuestionFormSchema>;

export const pdpTaskFormSchema = z.object({
  subcategory_id: z.string().uuid(),
  title: z.string().trim().min(1, "Title is required").max(150),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  is_published: z.boolean(),
  assigned_team_member_ids: z.array(z.string().uuid()),
});
export type PdpTaskFormValues = z.infer<typeof pdpTaskFormSchema>;

export const PDP_TASK_SUBMISSION_STATUSES = ["submitted", "approved", "rejected"] as const;
export type PdpTaskSubmissionStatus = (typeof PDP_TASK_SUBMISSION_STATUSES)[number];

export const pdpTaskSubmissionSchema = z.object({
  note: z.string().trim().max(2000).optional().or(z.literal("")),
});
export type PdpTaskSubmissionValues = z.infer<typeof pdpTaskSubmissionSchema>;

export const pdpTaskReviewSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  review_note: z.string().trim().max(2000).optional().or(z.literal("")),
});
export type PdpTaskReviewValues = z.infer<typeof pdpTaskReviewSchema>;

// Recurring check-in answers, keyed by question id -> free-text answer.
export const pdpCheckinAnswersSchema = z.record(z.string().uuid(), z.string().trim().max(2000));
export type PdpCheckinAnswers = Record<string, string>;

export const PDP_QUIZ_QUESTION_TYPES = [
  "single_choice",
  "multi_choice",
  "true_false",
  "matching",
  "rating",
  "short_answer",
] as const;
export type PdpQuizQuestionType = (typeof PDP_QUIZ_QUESTION_TYPES)[number];

export const PDP_QUIZ_QUESTION_TYPE_LABELS: Record<PdpQuizQuestionType, string> = {
  single_choice: "Single choice",
  multi_choice: "Multiple choice (multi-correct)",
  true_false: "True / False",
  matching: "Matching",
  rating: "Rating",
  short_answer: "Short answer (keyword match)",
};

// `options` shape depends on question_type — see lib/pdp-tribes/grading.ts
// for the exact per-type correct-answer/submitted-answer contract. Kept as
// a loose z.record here (same approach as applications' question `options`
// and `answers` columns) rather than a rigid discriminated union — the
// per-type editors in the builder UI are the real validation, this schema
// just gates the envelope fields.
// A quiz within a subcategory. A timed one can only be taken between
// starts_at and ends_at — ISO instants by the time they reach the server
// (the dialog converts its IST datetime-local inputs via istInputToISOString).
export const pdpQuizFormSchema = z
  .object({
    subcategory_id: z.string().uuid(),
    title: z.string().trim().min(1, "Quiz name is required").max(150),
    description: z.string().trim().max(2000).optional().or(z.literal("")),
    is_timed: z.boolean(),
    // Off: one attempt. On: a Junior Manager who fails can try again while
    // the quiz is open.
    allow_retakes: z.boolean(),
    starts_at: z.string().nullable(),
    ends_at: z.string().nullable(),
  })
  .refine((v) => !v.is_timed || !!v.starts_at, { message: "Pick a start date and time", path: ["starts_at"] })
  .refine((v) => !v.is_timed || !!v.ends_at, { message: "Pick an end date and time", path: ["ends_at"] })
  .refine((v) => !v.is_timed || !v.starts_at || !v.ends_at || new Date(v.ends_at) > new Date(v.starts_at), {
    message: "The end must be after the start",
    path: ["ends_at"],
  });
export type PdpQuizFormValues = z.infer<typeof pdpQuizFormSchema>;

export const pdpQuizQuestionFormSchema = z.object({
  subcategory_id: z.string().uuid(),
  quiz_id: z.string().uuid(),
  question_text: z.string().trim().min(1, "Question text is required").max(500),
  question_type: z.enum(PDP_QUIZ_QUESTION_TYPES),
  options: z.record(z.string(), z.unknown()),
  points: z.number().min(0.1).max(100),
  is_published: z.boolean(),
  assigned_team_member_ids: z.array(z.string().uuid()),
});
export type PdpQuizQuestionFormValues = z.infer<typeof pdpQuizQuestionFormSchema>;

// Submitted quiz answers, keyed by question id. Value shape per type:
// single_choice -> number, multi_choice -> number[], true_false -> boolean,
// matching -> number[], rating -> number, short_answer -> string.
export const pdpQuizAnswersSchema = z.record(z.string().uuid(), z.unknown());
export type PdpQuizAnswers = Record<string, unknown>;

export const PDP_CERTIFICATE_FONT_FAMILIES = ["helvetica", "times", "courier"] as const;
export type PdpCertificateFontFamily = (typeof PDP_CERTIFICATE_FONT_FAMILIES)[number];

export const PDP_CERTIFICATE_FONT_FAMILY_LABELS: Record<PdpCertificateFontFamily, string> = {
  helvetica: "Helvetica",
  times: "Times",
  courier: "Courier",
};

export const pdpCertificateTemplateFormSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(150),
  background_image_url: z.string().url("Upload a background image"),
  name_x: z.number(),
  name_y: z.number(),
  name_font_size: z.number().min(6).max(200),
  name_font_family: z.enum(PDP_CERTIFICATE_FONT_FAMILIES),
  name_bold: z.boolean(),
  name_italic: z.boolean(),
  name_color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex color like #1a1a1a"),
  pdp_title_x: z.number(),
  pdp_title_y: z.number(),
  pdp_title_font_size: z.number().min(6).max(200),
  pdp_title_font_family: z.enum(PDP_CERTIFICATE_FONT_FAMILIES),
  pdp_title_bold: z.boolean(),
  pdp_title_italic: z.boolean(),
  pdp_title_color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex color like #1a1a1a"),
  page_width: z.number().min(50),
  page_height: z.number().min(50),
  is_default: z.boolean(),
});
export type PdpCertificateTemplateFormValues = z.infer<typeof pdpCertificateTemplateFormSchema>;

// Attendance for a PDP tribe session (a calendar event for the tribe),
// marked by its responsibles: one entry per enrolled Junior Manager.
export const pdpSessionAttendanceSchema = z.object({
  calendar_event_id: z.string().uuid(),
  entries: z
    .array(
      z.object({
        team_member_id: z.string().uuid(),
        status: z.enum(MEETING_ATTENDANCE_STATUSES),
        remarks: z.string().trim().max(500).optional().or(z.literal("")),
      }),
    )
    .min(1, "Mark at least one person"),
});
