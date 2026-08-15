import { z } from "zod";
import { MEETING_ATTENDANCE_STATUSES } from "@/lib/validation/engagement";

export { MEETING_ATTENDANCE_STATUSES as ATTENDANCE_STATUSES };
export { MEETING_ATTENDANCE_LABELS as ATTENDANCE_STATUS_LABELS } from "@/lib/validation/engagement";
export { MEETING_ATTENDANCE_BADGE_VARIANT as ATTENDANCE_STATUS_BADGE_VARIANT } from "@/lib/validation/engagement";

export const attendanceFormSchema = z
  .object({
    subject_type: z.enum(["jm", "sm"]),
    team_member_id: z.string().uuid().optional(),
    user_id: z.string().uuid().optional(),
    event_date: z.string().min(1, "Date is required"),
    event_name: z.string().trim().min(2, "Event name is required").max(200),
    status: z.enum(MEETING_ATTENDANCE_STATUSES),
    remarks: z.string().trim().max(500).optional().or(z.literal("")),
    file_path: z.string().trim().optional().or(z.literal("")),
  })
  .refine((v) => (v.subject_type === "jm" ? !!v.team_member_id : !!v.user_id), {
    message: "Select who this attendance record is for",
    path: ["team_member_id"],
  });

export type AttendanceFormValues = z.infer<typeof attendanceFormSchema>;
