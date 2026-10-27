"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOrgManager, requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { attendanceFormSchema, bulkAttendanceFormSchema, editAttendanceEventSchema } from "@/lib/validation/attendance";
import { parseOrThrow } from "@/lib/validation/parse";

// Administrator/LCP/PM Manager (org-wide) and Vice President (own
// department) record attendance for either a Junior Manager or a Senior
// Manager. RLS enforces the same department scoping for VP server-side.
export async function createAttendance(values: unknown) {
  const actor = await requireRole("administrator", "pm_manager", "lcp", "vice_president");
  const parsed = parseOrThrow(attendanceFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendance")
    .insert({
      team_member_id: parsed.subject_type === "jm" ? parsed.team_member_id : null,
      user_id: parsed.subject_type === "sm" ? parsed.user_id : null,
      event_date: parsed.event_date,
      event_name: parsed.event_name,
      status: parsed.status,
      remarks: parsed.remarks || null,
      agenda_image_url: parsed.agenda_image_path || null,
      mom_url: parsed.mom_path || null,
      screenshot_urls: parsed.screenshot_paths && parsed.screenshot_paths.length > 0 ? parsed.screenshot_paths : null,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "attendance",
    recordId: data.id,
    action: "create",
    newValue: data,
    teamLeaderId: parsed.subject_type === "sm" ? parsed.user_id : undefined,
  });

  revalidatePath("/attendance");
  return data;
}

// Same authorization as createAttendance, but inserts one row per person in
// a single event at once — the bulk "record for a whole team" flow.
export async function createBulkAttendance(values: unknown) {
  const actor = await requireRole("administrator", "pm_manager", "lcp", "vice_president");
  const parsed = parseOrThrow(bulkAttendanceFormSchema, values);

  const supabase = await createClient();
  const screenshotUrls =
    parsed.screenshot_paths && parsed.screenshot_paths.length > 0 ? parsed.screenshot_paths : null;
  const rows = parsed.entries.map((e) => ({
    team_member_id: e.subject_type === "jm" ? e.subject_id : null,
    user_id: e.subject_type === "sm" ? e.subject_id : null,
    event_date: parsed.event_date,
    event_name: parsed.event_name,
    status: e.status,
    remarks: parsed.remarks || null,
    agenda_image_url: parsed.agenda_image_path || null,
    mom_url: parsed.mom_path || null,
    screenshot_urls: screenshotUrls,
  }));

  const { data, error } = await supabase.from("attendance").insert(rows).select();
  if (error) throw new Error(error.message);

  await Promise.all(
    data.map((row) =>
      logActivity({
        actor,
        module: "attendance",
        recordId: row.id,
        action: "create",
        newValue: row,
        teamLeaderId: row.user_id ?? undefined,
      }),
    ),
  );

  revalidatePath("/attendance");
  return { created: data.length };
}

// Org managers correcting an event that's already been recorded: every row
// of the event gets the (possibly new) name and date, and each person's
// status/remark is updated only where it actually changed.
export async function updateAttendanceEvent(values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(editAttendanceEventSchema, values);

  const supabase = await createClient();
  const { data: before, error: readError } = await supabase.from("attendance").select("*").in("id", parsed.record_ids);
  if (readError) throw new Error(readError.message);
  if (!before || before.length !== new Set(parsed.record_ids).size) throw new Error("Some attendance records no longer exist.");
  const beforeById = new Map(before.map((r) => [r.id, r]));
  const entryById = new Map(parsed.entries.map((e) => [e.id, e]));
  if ([...entryById.keys()].some((id) => !beforeById.has(id))) throw new Error("Unknown attendance record.");

  let updated = 0;
  for (const row of before) {
    const entry = entryById.get(row.id);
    const next = {
      event_name: parsed.event_name,
      event_date: parsed.event_date,
      status: entry?.status ?? row.status,
      remarks: entry ? entry.remarks || null : row.remarks,
    };
    if (
      next.event_name === row.event_name &&
      next.event_date === row.event_date &&
      next.status === row.status &&
      next.remarks === row.remarks
    ) {
      continue;
    }
    const { data, error } = await supabase.from("attendance").update(next).eq("id", row.id).select().single();
    if (error) throw new Error(error.message);
    updated += 1;
    await logActivity({
      actor,
      module: "attendance",
      recordId: row.id,
      action: "update",
      previousValue: row,
      newValue: data,
      teamLeaderId: row.user_id ?? undefined,
    });
  }

  revalidatePath("/attendance");
  return { updated };
}
