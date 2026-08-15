"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { attendanceFormSchema } from "@/lib/validation/attendance";

// Administrator/LCP/PM Manager (org-wide) and Vice President (own
// department) record attendance for either a Junior Manager or a Senior
// Manager. RLS enforces the same department scoping for VP server-side.
export async function createAttendance(values: unknown) {
  const actor = await requireRole("administrator", "pm_manager", "lcp", "vice_president");
  const parsed = attendanceFormSchema.parse(values);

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
      file_url: parsed.file_path || null,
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
