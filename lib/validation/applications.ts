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
  // A string array for choice-ish types, {max} for rating, or null.
  options: z.union([z.array(z.string().trim().min(1)), z.object({ max: z.number().int().min(2).max(10) }), z.null()]),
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

export const APPLICATION_AUDIENCE_TYPES = [
  "everyone",
  "specific_people",
  "department",
  "department_senior_managers",
  "department_junior_managers",
  "all_senior_managers",
  "all_junior_managers",
] as const;
export type ApplicationAudienceType = (typeof APPLICATION_AUDIENCE_TYPES)[number];

export const APPLICATION_AUDIENCE_TYPE_LABELS: Record<ApplicationAudienceType, string> = {
  everyone: "Everyone",
  specific_people: "Specific people",
  department: "Everyone in a department",
  department_senior_managers: "Senior Managers in a department",
  department_junior_managers: "Junior Managers in a department",
  all_senior_managers: "All Senior Managers",
  all_junior_managers: "All Junior Managers",
};

// Types that need a department picker alongside them.
export const AUDIENCE_TYPES_WITH_DEPARTMENT = new Set<ApplicationAudienceType>([
  "department",
  "department_senior_managers",
  "department_junior_managers",
]);

export const applicationAudienceFormSchema = z
  .object({
    application_id: z.string().uuid(),
    audience_type: z.enum(APPLICATION_AUDIENCE_TYPES),
    audience_department_id: z.string().uuid().nullable(),
    // Only used when audience_type is "specific_people".
    specific_people: z.array(
      z.union([z.object({ type: z.literal("sm"), user_id: z.string().uuid() }), z.object({ type: z.literal("jm"), team_member_id: z.string().uuid() })]),
    ),
  })
  .refine((v) => !AUDIENCE_TYPES_WITH_DEPARTMENT.has(v.audience_type) || !!v.audience_department_id, {
    message: "Choose a department",
    path: ["audience_department_id"],
  })
  .refine((v) => v.audience_type !== "specific_people" || v.specific_people.length > 0, {
    message: "Select at least one person",
    path: ["specific_people"],
  });

export type ApplicationAudienceFormValues = z.infer<typeof applicationAudienceFormSchema>;

// Senior Managers / Vice Presidents an application's responses are shared
// with (read-only). Replaces the whole list on every save.
export const applicationResponseViewersFormSchema = z.object({
  application_id: z.string().uuid(),
  user_ids: z.array(z.string().uuid()).max(500),
});

export type ApplicationResponseViewersFormValues = z.infer<typeof applicationResponseViewersFormSchema>;

// Submitted answers, keyed by question id. Value shape depends on type:
// short_answer/long_answer/dropdown/single_choice/date -> string,
// multiple_select -> string[], rating -> number, file_upload -> string[] (paths).
export const applicationAnswersSchema = z.record(z.string().uuid(), z.unknown());
export type ApplicationAnswers = Record<string, unknown>;
