import { z } from "zod";

// Same "any VP, not just People Management" reach used for SM task
// assignment (lib/actions/sm-tasks.ts) — leadership overriding an SM's own
// engagement record isn't an org-admin action, it's a leadership one. Lives
// here (not in lib/actions/engagement.ts) so both the server action and the
// page component can import it — a "use server" file can only export async
// functions.
export const ENGAGEMENT_OVERRIDE_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"] as const;

export const MEETING_ATTENDANCE_STATUSES = ["present", "late", "excused_absence", "unexcused_absence"] as const;

export const MEETING_ATTENDANCE_LABELS: Record<(typeof MEETING_ATTENDANCE_STATUSES)[number], string> = {
  present: "Present",
  late: "Late",
  excused_absence: "Excused Absence",
  unexcused_absence: "Unexcused Absence",
};

export const MEETING_ATTENDANCE_BADGE_VARIANT: Record<
  (typeof MEETING_ATTENDANCE_STATUSES)[number],
  "success" | "info" | "warning" | "destructive"
> = {
  present: "success",
  late: "info",
  excused_absence: "warning",
  unexcused_absence: "destructive",
};

export const engagementMeetingFormSchema = z.object({
  team_id: z.string().uuid().optional(),
  meeting_date: z.string().min(1, "Date is required"),
  meeting_time: z.string().optional().or(z.literal("")),
  engagement_type: z.string().trim().max(150).optional().or(z.literal("")),
  agenda: z.string().trim().max(2000).optional().or(z.literal("")),
  qualitative_feedback: z.string().trim().max(2000).optional().or(z.literal("")),
  agenda_image_path: z.string().trim().min(1, "Agenda picture is required"),
  presentation_path: z.string().trim().min(1, "Presentation is required"),
  mom_path: z.string().trim().optional().or(z.literal("")),
  screenshot_paths: z.array(z.string().trim().min(1)).min(1, "At least one screenshot is required"),
  attendance: z.record(z.string().uuid(), z.enum(MEETING_ATTENDANCE_STATUSES)),
});

export type EngagementMeetingFormValues = z.infer<typeof engagementMeetingFormSchema>;
