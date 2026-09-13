import { z } from "zod";

export const APPLICATION_QUESTION_TYPES = [
  "short_answer",
  "long_answer",
  "single_choice",
  "multiple_select",
  "dropdown",
  "rating",
  "date",
  "file_upload",
] as const;
export type ApplicationQuestionType = (typeof APPLICATION_QUESTION_TYPES)[number];

export const APPLICATION_QUESTION_TYPE_LABELS: Record<ApplicationQuestionType, string> = {
  short_answer: "Short answer",
  long_answer: "Long answer",
  single_choice: "Single choice",
  multiple_select: "Multiple select",
  dropdown: "Dropdown",
  rating: "Rating",
  date: "Date",
  file_upload: "File upload",
};

// Types with a fixed list of options (Add option / one-per-line UI).
export const QUESTION_TYPES_WITH_OPTIONS = new Set<ApplicationQuestionType>([
  "single_choice",
  "multiple_select",
  "dropdown",
]);

// Only a single-answer choice question can drive "go to section based on
// answer" — mirrors Google Forms, where checkboxes (multiple answers) can't.
export const QUESTION_TYPES_WITH_BRANCHING = new Set<ApplicationQuestionType>(["single_choice", "dropdown"]);

// Sentinel branching targets alongside a real section id.
export const BRANCH_NEXT = "__next__";
export const BRANCH_SUBMIT = "__submit__";

export const applicationFormSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(200),
    description: z.string().trim().max(4000).optional().or(z.literal("")),
    start_at: z.string().min(1, "Start date/time is required"),
    end_at: z.string().min(1, "End date/time is required"),
    is_published: z.boolean(),
    allow_multiple_submissions: z.boolean(),
    max_submissions_per_person: z.number().int().positive().nullable(),
    allow_edit_after_submit: z.boolean(),
  })
  .refine((v) => new Date(v.end_at).getTime() > new Date(v.start_at).getTime(), {
    message: "End must be after start",
    path: ["end_at"],
  });

export type ApplicationFormValues = z.infer<typeof applicationFormSchema>;

export const applicationSectionFormSchema = z.object({
  application_id: z.string().uuid(),
  title: z.string().trim().min(1, "Title is required").max(200),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  section_order: z.number().int(),
  // Where to go after this section when no question's branching overrides
  // it — a section id, "__submit__", or null (= natural document order).
  default_next: z.string().nullable(),
});

export type ApplicationSectionFormValues = z.infer<typeof applicationSectionFormSchema>;

export const applicationQuestionFormSchema = z.object({
  application_id: z.string().uuid(),
  section_id: z.string().uuid(),
  question_text: z.string().trim().min(1, "Question text is required").max(1000),
  help_text: z.string().trim().max(1000).optional().or(z.literal("")),
  question_type: z.enum(APPLICATION_QUESTION_TYPES),
  options: z.array(z.string().trim().min(1)).nullable(),
  is_required: z.boolean(),
  question_order: z.number().int(),
  // Keyed by option value (or "__default__") -> target section id, "__next__", or "__submit__".
  branching: z.record(z.string(), z.string()).nullable(),
});

export type ApplicationQuestionFormValues = z.infer<typeof applicationQuestionFormSchema>;

export const updateApplicationQuestionFormSchema = applicationQuestionFormSchema.extend({
  id: z.string().uuid(),
});

export type UpdateApplicationQuestionFormValues = z.infer<typeof updateApplicationQuestionFormSchema>;

export const applicationResourceFormSchema = z.object({
  application_id: z.string().uuid(),
  title: z.string().trim().min(1, "Title is required").max(150),
  url: z.string().trim().url("Enter a valid URL").optional().or(z.literal("")),
  file_path: z.string().trim().optional().or(z.literal("")),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
});

export type ApplicationResourceFormValues = z.infer<typeof applicationResourceFormSchema>;

// Submitted answers, keyed by question id. Value shape depends on type:
// short_answer/long_answer/dropdown/single_choice/date -> string,
// multiple_select -> string[], rating -> number, file_upload -> string[] (paths).
export const applicationAnswersSchema = z.record(z.string().uuid(), z.unknown());
export type ApplicationAnswers = Record<string, unknown>;
