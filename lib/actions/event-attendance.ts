"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { eventAttendanceFormSchema, ownEventAttendanceFormSchema } from "@/lib/validation/event-attendance";
import { parseOrThrow } from "@/lib/validation/parse";

// Senior Managers mark whether each of their own Junior Managers is
// attending a given event — one submit upserts the whole batch. RLS still
// enforces "own team only"; this is just for a clean error message.
export async function markEventAttendance(values: unknown) {
  const actor = await requireRole("senior_manager");
  const parsed = parseOrThrow(eventAttendanceFormSchema, values);

  const supabase = await createClient();
  const rows = parsed.entries.map((e) => ({
    calendar_event_id: parsed.calendar_event_id,
    team_member_id: e.team_member_id,
    is_attending: e.is_attending,
    reason: e.is_attending ? null : e.reason || null,
    answers: e.answers ?? {},
    marked_by: actor.id,
    updated_at: new Date().toISOString(),
  }));

  const { error } = await supabase
    .from("event_attendance")
    .upsert(rows, { onConflict: "calendar_event_id,team_member_id" });
  if (error) throw new Error(error.message);

  revalidatePath(`/calendar/${parsed.calendar_event_id}/rsvp`);
  return { updated: rows.length };
}

// A Senior Manager RSVPing for themselves (subject = user_id, not a JM's
// team_member_id) — separate from markEventAttendance since it's a single
// row keyed by the actor's own id, not a batch over their team.
export async function markOwnEventAttendance(values: unknown) {
  const actor = await requireRole("senior_manager");
  const parsed = parseOrThrow(ownEventAttendanceFormSchema, values);

  const supabase = await createClient();
  const { error } = await supabase.from("event_attendance").upsert(
    {
      calendar_event_id: parsed.calendar_event_id,
      user_id: actor.id,
      is_attending: parsed.is_attending,
      reason: parsed.is_attending ? null : parsed.reason || null,
      answers: parsed.answers ?? {},
      marked_by: actor.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "calendar_event_id,user_id" },
  );
  if (error) throw new Error(error.message);

  revalidatePath(`/calendar/${parsed.calendar_event_id}/rsvp`);
}
