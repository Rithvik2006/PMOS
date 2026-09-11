import { z } from "zod";

export const eventAttendanceEntrySchema = z
  .object({
    team_member_id: z.string().uuid(),
    is_attending: z.boolean(),
    reason: z.string().trim().max(500).optional().or(z.literal("")),
    // Answers to the event's custom Yes/No questions, keyed by question id.
    answers: z.record(z.string().uuid(), z.boolean()).optional(),
  })
  .refine((v) => v.is_attending || (v.reason && v.reason.trim().length > 0), {
    message: "Give a reason for not attending",
    path: ["reason"],
  });

export const eventAttendanceFormSchema = z.object({
  calendar_event_id: z.string().uuid(),
  entries: z.array(eventAttendanceEntrySchema).min(1, "No team members to mark"),
});

export type EventAttendanceFormValues = z.infer<typeof eventAttendanceFormSchema>;

// A Senior Manager RSVPing for themselves, alongside marking their JMs.
export const ownEventAttendanceFormSchema = z
  .object({
    calendar_event_id: z.string().uuid(),
    is_attending: z.boolean(),
    reason: z.string().trim().max(500).optional().or(z.literal("")),
    answers: z.record(z.string().uuid(), z.boolean()).optional(),
  })
  .refine((v) => v.is_attending || (v.reason && v.reason.trim().length > 0), {
    message: "Give a reason for not attending",
    path: ["reason"],
  });

export type OwnEventAttendanceFormValues = z.infer<typeof ownEventAttendanceFormSchema>;
