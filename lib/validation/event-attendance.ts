import { z } from "zod";

export const eventAttendanceEntrySchema = z
  .object({
    team_member_id: z.string().uuid(),
    is_attending: z.boolean(),
    reason: z.string().trim().max(500).optional().or(z.literal("")),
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
