"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { eventAttendanceFormSchema } from "@/lib/validation/event-attendance";

// Senior Managers mark whether each of their own Junior Managers is
// attending a given event — one submit upserts the whole batch. RLS still
// enforces "own team only"; this is just for a clean error message.
export async function markEventAttendance(values: unknown) {
  const actor = await requireRole("senior_manager");
  const parsed = eventAttendanceFormSchema.parse(values);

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
