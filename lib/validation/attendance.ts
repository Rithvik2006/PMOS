import { z } from "zod";
import { MEETING_ATTENDANCE_STATUSES } from "@/lib/validation/engagement";

export { MEETING_ATTENDANCE_STATUSES as ATTENDANCE_STATUSES };
export { MEETING_ATTENDANCE_LABELS as ATTENDANCE_STATUS_LABELS } from "@/lib/validation/engagement";
export { MEETING_ATTENDANCE_BADGE_VARIANT as ATTENDANCE_STATUS_BADGE_VARIANT } from "@/lib/validation/engagement";

// Reference materials for the event — added by Admin/LCP/PM Manager/VP
// (whoever can record attendance at all), shown read-only to the Junior/
// Senior Managers whose attendance was recorded, same as Engagement's
// meeting fields.
const referenceFilesSchema = {
  agenda_image_path: z.string().trim().optional().or(z.literal("")),
  mom_path: z.string().trim().optional().or(z.literal("")),
  screenshot_paths: z.array(z.string().trim().min(1)).optional(),
};

export const attendanceFormSchema = z
  .object({
    subject_type: z.enum(["jm", "sm"]),
    team_member_id: z.string().uuid().optional(),
    user_id: z.string().uuid().optional(),
    event_date: z.string().min(1, "Date is required"),
    event_name: z.string().trim().min(2, "Event name is required").max(200),
    status: z.enum(MEETING_ATTENDANCE_STATUSES),
    remarks: z.string().trim().max(500).optional().or(z.literal("")),
    ...referenceFilesSchema,
  })
  .refine((v) => (v.subject_type === "jm" ? !!v.team_member_id : !!v.user_id), {
    message: "Select who this attendance record is for",
    path: ["team_member_id"],
  });

export type AttendanceFormValues = z.infer<typeof attendanceFormSchema>;

// Records one event's attendance for a whole team (or any picked subset of
// it) at once, instead of one person at a time — each entry carries its
// own status so a manager can mark most people present and adjust just the
// exceptions. Reference files are shared across the whole batch (one event).
export const bulkAttendanceFormSchema = z.object({
  event_date: z.string().min(1, "Date is required"),
  event_name: z.string().trim().min(2, "Event name is required").max(200),
  remarks: z.string().trim().max(500).optional().or(z.literal("")),
  ...referenceFilesSchema,
  entries: z
    .array(
      z.object({
        subject_type: z.enum(["jm", "sm"]),
        subject_id: z.string().uuid(),
        status: z.enum(MEETING_ATTENDANCE_STATUSES),
      }),
    )
    .min(1, "Select at least one person"),
});

export type BulkAttendanceFormValues = z.infer<typeof bulkAttendanceFormSchema>;

// Correcting an event that was already recorded: rename/redate it, and
// change any person's status or remark (e.g. Late → Present).
export const editAttendanceEventSchema = z.object({
  record_ids: z.array(z.string().uuid()).min(1),
  event_date: z.string().min(1, "Date is required"),
  event_name: z.string().trim().min(2, "Event name is required").max(200),
  entries: z
    .array(
      z.object({
        id: z.string().uuid(),
        status: z.enum(MEETING_ATTENDANCE_STATUSES),
        remarks: z.string().trim().max(500).optional().or(z.literal("")),
      }),
    )
    .min(1),
});

export type EditAttendanceEventValues = z.infer<typeof editAttendanceEventSchema>;
