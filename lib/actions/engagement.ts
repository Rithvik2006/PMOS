"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { engagementMeetingFormSchema } from "@/lib/validation/engagement";

// Senior Manager records an engagement meeting for their own team; an
// Administrator/PM Manager/LCP/Vice President can record one on a Team
// Leader's behalf by passing team_id explicitly (RLS enforces scoping).
// File fields carry Supabase Storage object paths — the files themselves
// were already uploaded client-side before this action runs.
export async function createEngagementMeeting(values: unknown) {
  const actor = await requireUser();
  const parsed = engagementMeetingFormSchema.parse(values);

  const supabase = await createClient();

  let teamId = parsed.team_id;
  if (actor.role === "senior_manager") {
    const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", actor.id).single();
    if (!team) throw new Error("No team found");
    teamId = team.id;
  } else if (!teamId) {
    throw new Error("team_id is required when recording engagement on behalf of a team");
  }

  const { data: team } = await supabase.from("teams").select("team_leader_id").eq("id", teamId).single();

  const { data: members } = await supabase
    .from("team_members")
    .select("id")
    .eq("team_id", teamId)
    .eq("is_active", true);

  const { data: meeting, error } = await supabase
    .from("engagement_meetings")
    .insert({
      team_id: teamId,
      meeting_date: parsed.meeting_date,
      meeting_time: parsed.meeting_time || null,
      engagement_type: parsed.engagement_type || null,
      agenda: parsed.agenda || null,
      qualitative_feedback: parsed.qualitative_feedback || null,
      agenda_image_url: parsed.agenda_image_path,
      presentation_url: parsed.presentation_path,
      mom_url: parsed.mom_path || null,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  const screenshotRows = parsed.screenshot_paths.map((path, i) => ({
    engagement_meeting_id: meeting.id,
    file_url: path,
    file_order: i,
  }));
  const { error: screenshotError } = await supabase
    .from("engagement_meeting_screenshots")
    .insert(screenshotRows);
  if (screenshotError) throw new Error(screenshotError.message);

  const attendanceRows = (members ?? []).map((m) => ({
    engagement_meeting_id: meeting.id,
    team_member_id: m.id,
    status: parsed.attendance[m.id] ?? "unexcused_absence",
  }));

  if (attendanceRows.length > 0) {
    const { error: attendanceError } = await supabase.from("engagement_attendance").insert(attendanceRows);
    if (attendanceError) throw new Error(attendanceError.message);
  }

  await logActivity({
    actor,
    module: "engagement_meetings",
    recordId: meeting.id,
    action: "create",
    newValue: meeting,
    teamLeaderId: team?.team_leader_id,
  });

  revalidatePath("/engagement");
  revalidatePath(`/team-tracker/${teamId}`);
  return meeting;
}

// Corrects a single Junior Manager's attendance status for a meeting that
// already happened. Available to the meeting's own Senior Manager and to
// Administrator/PM Manager/LCP/Vice President overriding on their behalf
// (RLS enforces scoping); always logged with a reason since it changes an
// existing record.
export async function updateEngagementAttendanceStatus(
  attendanceId: string,
  status: string,
  overrideReason?: string,
) {
  const actor = await requireUser();

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("engagement_attendance")
    .select("*, engagement_meetings!inner(team_id, teams!inner(team_leader_id))")
    .eq("id", attendanceId)
    .single();
  if (!before) throw new Error("Attendance record not found");

  const isOverride = actor.role !== "senior_manager";
  if (isOverride && !overrideReason) {
    throw new Error("A reason is required when overriding a Team Leader's attendance record");
  }

  const { data, error } = await supabase
    .from("engagement_attendance")
    .update({ status: status as never })
    .eq("id", attendanceId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  const meeting = before.engagement_meetings as unknown as { team_id: string; teams: { team_leader_id: string } };

  await logActivity({
    actor,
    module: "engagement_attendance",
    recordId: attendanceId,
    action: "update",
    previousValue: before,
    newValue: data,
    teamLeaderId: meeting.teams.team_leader_id,
    reason: isOverride ? overrideReason : null,
  });

  revalidatePath("/engagement");
  revalidatePath(`/team-tracker/${meeting.team_id}`);
  return data;
}
