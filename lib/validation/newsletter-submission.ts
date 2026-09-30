import { z } from "zod";

export const SUBMISSION_TYPES = ["department_diary", "lec", "general"] as const;
export type SubmissionType = (typeof SUBMISSION_TYPES)[number];

export const SUBMISSION_TYPE_LABEL: Record<SubmissionType, string> = {
  department_diary: "Department Diaries",
  lec: "LEC",
  general: "General",
};

export const GENERAL_CATEGORIES = ["blog", "poem", "photography", "story", "other"] as const;
export const GENERAL_CATEGORY_LABEL: Record<(typeof GENERAL_CATEGORIES)[number], string> = {
  blog: "Blog",
  poem: "Poem",
  photography: "Photography",
  story: "Story",
  other: "Other",
};

export const MAX_SUBMISSION_PHOTOS = 10;

// Which submission types each role may create — mirrors the
// newsletter_submissions_insert RLS policy.
export const SUBMITTER_TYPES: Partial<Record<string, SubmissionType[]>> = {
  vice_president: ["department_diary", "lec", "general"],
  senior_manager: ["lec", "general"],
  junior_manager: ["general"],
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v));

export const departmentDiarySchema = z.object({
  submission_type: z.literal("department_diary"),
  department_id: z.string().uuid("Select a department"),
  issue_month: z.string().regex(/^\d{4}-\d{2}-01$/, "Select a month"),
  tagline: z.string().trim().min(2, "Tagline is required").max(200),
  highlights: z.string().trim().min(10, "Tell us what happened this month").max(5000),
  biggest_wins: z.string().trim().min(5, "Add the biggest wins").max(3000),
  one_word: z
    .string()
    .trim()
    .min(1, "One word is required")
    .max(40)
    .refine((v) => !/\s/.test(v), "Just one word, please"),
  photo_paths: z.array(z.string().min(1)).min(2, "Add at least 2 photos").max(4, "At most 4 photos"),
});

export const lecSubmissionSchema = z
  .object({
    submission_type: z.literal("lec"),
    title: z.string().trim().min(2, "LEC name is required").max(150),
    body: optionalText(10000),
    cta: z.string().trim().min(2, "Call to action is required").max(500),
    photo_paths: z.array(z.string().min(1)).max(MAX_SUBMISSION_PHOTOS),
  })
  .refine((v) => v.body !== null || v.photo_paths.length > 0, {
    message: "Add some text, pictures, or both",
    path: ["body"],
  });

export const generalSubmissionSchema = z
  .object({
    submission_type: z.literal("general"),
    title: z.string().trim().min(2, "Title is required").max(150),
    category: z.enum(GENERAL_CATEGORIES, { message: "Select a category" }),
    body: optionalText(20000),
    photo_paths: z.array(z.string().min(1)).max(MAX_SUBMISSION_PHOTOS),
  })
  .refine((v) => v.body !== null || v.photo_paths.length > 0, {
    message: "Add some text, photos, or both",
    path: ["body"],
  });

export const newsletterSubmissionSchema = z.union([
  departmentDiarySchema,
  lecSubmissionSchema,
  generalSubmissionSchema,
]);

export type DepartmentDiaryValues = z.input<typeof departmentDiarySchema>;
export type LecSubmissionValues = z.input<typeof lecSubmissionSchema>;
export type GeneralSubmissionValues = z.input<typeof generalSubmissionSchema>;
