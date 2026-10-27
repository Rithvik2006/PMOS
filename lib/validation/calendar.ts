import { z } from "zod";

export const EVENT_MODES = ["offline", "online", "whatsapp"] as const;
export type EventMode = (typeof EVENT_MODES)[number];

export const EVENT_MODE_LABELS: Record<EventMode, string> = {
  offline: "Offline",
  online: "Online",
  whatsapp: "WhatsApp",
};

export const EVENT_MODE_LOCATION_LABEL: Record<EventMode, string> = {
  offline: "Place name",
  online: "Meeting link",
  whatsapp: "WhatsApp link / group",
};

export const EVENT_VISIBILITIES = [
  "only_me",
  "leadership",
  "senior_managers",
  "junior_managers",
  "all_departments",
  "everyone",
  "pdp_tribe",
] as const;
export type EventVisibility = (typeof EVENT_VISIBILITIES)[number];

// The general-audience options; "pdp_tribe" is offered separately, only to
// people who can schedule for at least one tribe.
export const GENERAL_EVENT_VISIBILITIES = EVENT_VISIBILITIES.filter((v) => v !== "pdp_tribe");

export const EVENT_VISIBILITY_LABELS: Record<EventVisibility, string> = {
  only_me: "Only me",
  leadership: "Only VPs / Admin / LCP / PM Managers",
  senior_managers: "Senior Managers",
  junior_managers: "My team (Junior Managers)",
  all_departments: "All departments",
  everyone: "Everyone",
  pdp_tribe: "A PDP tribe — a whole category or one subcategory",
};

// Senior Managers can only share an event with themselves or their own
// team — never org-wide — enforced again here for the form, and for real
// by RLS on insert.
export const SM_EVENT_VISIBILITIES: EventVisibility[] = ["only_me", "junior_managers"];

export const REMINDER_OPTIONS = [
  { value: "none", label: "No reminder", minutes: null },
  { value: "15", label: "15 minutes before", minutes: 15 },
  { value: "60", label: "1 hour before", minutes: 60 },
  { value: "1440", label: "1 day before", minutes: 1440 },
  { value: "10080", label: "1 week before", minutes: 10080 },
] as const;

export const calendarEventFormSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(200),
    description: z.string().trim().max(2000).optional().or(z.literal("")),
    mode: z.enum(EVENT_MODES),
    location_detail: z.string().trim().max(500).optional().or(z.literal("")),
    event_date: z.string().min(1, "Date is required"),
    event_time: z.string().optional().or(z.literal("")),
    visibility: z.enum(EVENT_VISIBILITIES),
    // Who a "pdp_tribe" event is for: a whole PDP category, or one
    // subcategory — exactly one of these is set.
    pdp_category_id: z.string().uuid().optional().or(z.literal("")),
    pdp_subcategory_id: z.string().uuid().optional().or(z.literal("")),
    remind_before_minutes: z.number().nullable(),
    // Optional external form (e.g. a Google Form) attendees fill out —
    // linked from the RSVP page alongside the attending/not-attending marking.
    form_link: z.string().trim().url("Enter a valid URL").optional().or(z.literal("")),
    // Custom Yes/No questions a Team Leader answers per Junior Manager on
    // the RSVP page, alongside attending/not attending (e.g. "Did they
    // fill the RSVP form?"). Set once at event creation.
    questions: z.array(z.string().trim().min(1).max(300)).max(20).optional(),
  })
  .refine((v) => v.mode !== "offline" || !!v.location_detail, {
    message: "Place name is required for an offline event",
    path: ["location_detail"],
  })
  .refine((v) => v.mode !== "online" || !!v.location_detail, {
    message: "Meeting link is required for an online event",
    path: ["location_detail"],
  })
  .refine((v) => v.mode !== "whatsapp" || !!v.location_detail, {
    message: "WhatsApp link/group is required for a WhatsApp event",
    path: ["location_detail"],
  })
  .refine((v) => v.visibility !== "pdp_tribe" || !!v.pdp_category_id !== !!v.pdp_subcategory_id, {
    message: "Choose which category or subcategory this session is for",
    path: ["pdp_subcategory_id"],
  });

export type CalendarEventFormValues = z.infer<typeof calendarEventFormSchema>;
