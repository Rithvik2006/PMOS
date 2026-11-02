import { z } from "zod";

// Same "any VP, not just People Management" reach used for SM task
// assignment (lib/actions/sm-tasks.ts) — leadership overriding an SM's own
// engagement record isn't an org-admin action, it's a leadership one. Lives
// here (not in lib/actions/engagement.ts) so both the server action and the
// page component can import it — a "use server" file can only export async
// functions.
export const ENGAGEMENT_OVERRIDE_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"] as const;

// "O2O" (one-on-one) is handled specially throughout the form/action —
// see engagementMeetingFormSchema's superRefine and
// lib/actions/engagement.ts. "Custom field" isn't a real value; it's a UI
// sentinel in the dialog that reveals a free-text input instead.
export const ENGAGEMENT_TYPES = [
  "MBM",
  "GBM",
  "LCM",
  "STM",
  "O2O",
  "Team Meet",
  "Conference",
  "Event",
  "Team Day",
  "LC Day",
  "Team Building",
  "Updates",
  "Chill Space",
  "Skill Based",
  "Department Meeting",
  "Synergy Meet",
] as const;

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

// Base shape only — agenda_image_path/presentation_path aren't required
// here because O2O meetings skip them entirely (see superRefine below,
// which enforces the right fields for each engagement_type).
const engagementMeetingBaseSchema = z.object({
  team_id: z.string().uuid().optional(),
  meeting_date: z.string().min(1, "Date is required"),
  meeting_time: z.string().optional().or(z.literal("")),
  engagement_type: z.string().trim().max(150).optional().or(z.literal("")),
  // Doubles as the "O2O Summary" field when engagement_type is O2O.
  agenda: z.string().trim().max(2000).optional().or(z.literal("")),
  qualitative_feedback: z.string().trim().max(2000).optional().or(z.literal("")),
  agenda_image_path: z.string().trim().optional().or(z.literal("")),
  presentation_path: z.string().trim().optional().or(z.literal("")),
  mom_path: z.string().trim().optional().or(z.literal("")),
  screenshot_paths: z.array(z.string().trim().min(1)).min(1, "At least one screenshot is required"),
  attendance: z.record(z.string().uuid(), z.enum(MEETING_ATTENDANCE_STATUSES)),
  // Who the O2O was with — required only when engagement_type is O2O.
  // That person is the sole attendance record created for the meeting.
  o2o_member_id: z.string().uuid().optional().or(z.literal("")),
  // Who a Synergy Meet was held with: another team or a PM Manager, by id.
  // Required only for that type, ignored (and cleared) for every other.
  synergy_with: z.string().uuid().optional().or(z.literal("")),
});

export const SYNERGY_MEET_TYPE = "Synergy Meet";

export const engagementMeetingFormSchema = engagementMeetingBaseSchema.superRefine((values, ctx) => {
  if (values.engagement_type === SYNERGY_MEET_TYPE && !values.synergy_with) {
    ctx.addIssue({
      code: "custom",
      message: "Select who this Synergy Meet was with",
      path: ["synergy_with"],
    });
  }
  if (values.engagement_type === "O2O") {
    if (!values.agenda?.trim()) {
      ctx.addIssue({ code: "custom", message: "O2O summary is required", path: ["agenda"] });
    }
    if (!values.o2o_member_id) {
      ctx.addIssue({ code: "custom", message: "Select who this O2O was with", path: ["o2o_member_id"] });
    }
  } else {
    if (!values.agenda_image_path?.trim()) {
      ctx.addIssue({ code: "custom", message: "Agenda picture is required", path: ["agenda_image_path"] });
    }
    if (!values.presentation_path?.trim()) {
      ctx.addIssue({ code: "custom", message: "Presentation is required", path: ["presentation_path"] });
    }
  }
});

export type EngagementMeetingFormValues = z.infer<typeof engagementMeetingBaseSchema>;
