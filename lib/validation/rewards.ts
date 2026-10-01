import { z } from "zod";

// One line of an award submission: either a task (an RnR metric parameter —
// metric_parameter_id set, band_index picks which of its point bands applies,
// quantity multiplies the band's points) or a manual/ad-hoc amount
// (metric_parameter_id null, manual_points set directly — quantity is ignored). A single award
// submission can carry several of these at once (e.g. 3 tasks awarded to
// the same member in one go), each becoming its own reward_entries row so
// they can still be approved/rejected/deleted independently.
// `detail` is required on every item — e.g. a task named "OC/CC Applied"
// needs the awarder to say which OC/CC, and a second task in the same
// submission needs its own reason too. It becomes that row's reward_entries
// note (there's no separate whole-submission note anymore).
export const awardItemFormSchema = z
  .object({
    metric_parameter_id: z.string().uuid().nullable(),
    // Index into the parameter's bands; omitted means the first/only band.
    band_index: z.number().int().min(0).optional(),
    quantity: z.number().min(0.1).max(1000).default(1),
    manual_points: z.number().int().optional(),
    detail: z.string().trim().min(1, "Say what this was for").max(500),
  })
  .refine((v) => v.metric_parameter_id !== null || v.manual_points !== undefined, {
    message: "Enter a points amount for a manual award",
    path: ["manual_points"],
  });

export type AwardItemFormValues = z.infer<typeof awardItemFormSchema>;

// Same dual-FK "subject" pattern as strikes/attendance: exactly one of
// team_member_id (a Junior Manager) / user_id (a Senior Manager) is set.
// A Senior Manager can only award subject_type "jm" (their own team, RLS
// enforces the "own team" part); org managers can only award "sm".
export const awardPointsFormSchema = z
  .object({
    subject_type: z.enum(["jm", "sm"]),
    team_member_id: z.string().uuid().optional(),
    user_id: z.string().uuid().optional(),
    // When true, every item's points are stored negative (removing points
    // instead of awarding them) — its own entries, not an edit of past ones.
    subtract_mode: z.boolean().default(false),
    items: z.array(awardItemFormSchema).min(1, "Add at least one task"),
    photo_path: z.string().trim().optional().or(z.literal("")),
    period: z.string().min(1, "Month is required"),
  })
  .refine((v) => (v.subject_type === "jm" ? !!v.team_member_id : !!v.user_id), {
    message: "Select who these points are for",
    path: ["team_member_id"],
  });

export type AwardPointsFormValues = z.infer<typeof awardPointsFormSchema>;

// Editing an already-awarded points entry (org managers, Senior Manager
// entries): the final points value, why, and which month it counts in.
export const editRewardEntryFormSchema = z.object({
  points: z.number().int("Points must be a whole number").refine((v) => v !== 0, "Points can't be 0"),
  note: z.string().trim().min(1, "Say what this was for").max(500),
  period: z.string().regex(/^\d{4}-\d{2}-01$/, "Select a month"),
});

export type EditRewardEntryFormValues = z.infer<typeof editRewardEntryFormSchema>;

export const rejectRewardEntryFormSchema = z.object({
  reason: z.string().trim().min(1, "A reason is required").max(1000),
});

export type RejectRewardEntryFormValues = z.infer<typeof rejectRewardEntryFormSchema>;

export const PEER_QUESTION_TYPES = ["short_text", "textarea", "choice"] as const;
export type PeerQuestionType = (typeof PEER_QUESTION_TYPES)[number];

export const peerQuestionFormSchema = z
  .object({
    question_text: z.string().trim().min(2, "Question text is required").max(500),
    helper_text: z.string().trim().max(500).optional().or(z.literal("")),
    question_type: z.enum(PEER_QUESTION_TYPES),
    is_required: z.boolean().default(true),
    // Only used (and required to have 2+ non-empty entries) when
    // question_type is "choice" — the options a respondent picks from.
    // Blank entries are allowed here (the form keeps empty slots around) and
    // dropped by the actions; the refine below counts only non-empty ones.
    choices: z.array(z.string().trim()).optional(),
  })
  .refine((v) => v.question_type !== "choice" || (v.choices?.filter(Boolean).length ?? 0) >= 2, {
    message: "Add at least 2 choices",
    path: ["choices"],
  });

export type PeerQuestionFormValues = z.infer<typeof peerQuestionFormSchema>;

// Public nomination form — no signed-in user, so nominee is picked from a
// name search rather than a role-scoped list. Same dual-FK subject pattern
// as everywhere else; answers is keyed by question id.
export const peerResponseFormSchema = z
  .object({
    nominator_name: z.string().trim().min(1, "Your name is required").max(150),
    // Optional and free-form on purpose — no format check.
    nominator_email: z.string().trim().max(200).optional(),
    is_anonymous: z.boolean().default(false),
    subject_type: z.enum(["jm", "sm"]),
    team_member_id: z.string().uuid().optional(),
    user_id: z.string().uuid().optional(),
    answers: z.record(z.string(), z.string().trim().max(2000)),
  })
  .refine((v) => (v.subject_type === "jm" ? !!v.team_member_id : !!v.user_id), {
    message: "Select who you're recognizing",
    path: ["team_member_id"],
  });

export type PeerResponseFormValues = z.infer<typeof peerResponseFormSchema>;
