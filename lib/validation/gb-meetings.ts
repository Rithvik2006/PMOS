import { z } from "zod";

export const GBM_ANSWER_TYPES = ["rating_1_10", "rating_0_10", "yes_no", "text"] as const;
export type GbmAnswerType = (typeof GBM_ANSWER_TYPES)[number];

export const GBM_ANSWER_TYPE_LABELS: Record<GbmAnswerType, string> = {
  rating_1_10: "Rating 1–10",
  rating_0_10: "Rating 0–10 (NPS-style)",
  yes_no: "Yes / No",
  text: "Text answer",
};

export function ratingRange(type: GbmAnswerType): [number, number] | null {
  if (type === "rating_1_10") return [1, 10];
  if (type === "rating_0_10") return [0, 10];
  return null;
}

const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));

export const gbmMeetingFormSchema = z.object({
  department_id: z.string().uuid("Choose a department"),
  held_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the meeting date"),
  title: optionalText(200),
  notes: optionalText(4000),
});
export type GbmMeetingFormValues = z.infer<typeof gbmMeetingFormSchema>;

export const gbmMeetingDetailsSchema = gbmMeetingFormSchema.omit({ department_id: true });
export type GbmMeetingDetailsValues = z.infer<typeof gbmMeetingDetailsSchema>;

export const gbmAttendanceSchema = z.object({
  meeting_id: z.string().uuid(),
  entries: z
    .array(
      z.object({
        attendee_id: z.string().uuid(),
        is_present: z.boolean(),
        absence_reason: optionalText(500),
      }),
    )
    .max(1000),
});
export type GbmAttendanceValues = z.infer<typeof gbmAttendanceSchema>;

// One answer cell. Which of rating / yes_no / text_answer is allowed depends
// on the question's type — checked in the action against the stored question.
export const gbmResponseSchema = z.object({
  meeting_id: z.string().uuid(),
  attendee_id: z.string().uuid(),
  meeting_question_id: z.string().uuid(),
  rating: z.number().int().min(0).max(10).nullable(),
  yes_no: z.boolean().nullable(),
  text_answer: z.string().max(2000).nullable(),
  remarks: z.string().max(2000).nullable(),
});
export type GbmResponseValues = z.infer<typeof gbmResponseSchema>;

export const gbmQuestionFormSchema = z.object({
  section: z.string().trim().min(1, "Section is required").max(120),
  question_text: z.string().trim().min(1, "Question is required").max(1000),
  answer_type: z.enum(GBM_ANSWER_TYPES),
  flag_no: z.boolean(),
});
export type GbmQuestionFormValues = z.infer<typeof gbmQuestionFormSchema>;
