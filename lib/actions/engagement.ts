"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guards";
import type { CurrentUser } from "@/lib/auth/session";
import { logActivity } from "@/lib/activity-log";
import {
  engagementMeetingFormSchema,
  ENGAGEMENT_OVERRIDE_ROLES,
  SYNERGY_MEET_TYPE,
} from "@/lib/validation/engagement";
import { parseOrThrow } from "@/lib/validation/parse";
import { r2DeleteObject, R2_PRIVATE_BUCKET } from "@/lib/r2-client";

// Meeting uploads live in R2 under engagement-files/<path> (the path is what
// the meeting rows store). Best-effort: a file that fails to delete is left
// behind rather than failing the edit/delete that's already been saved.
async function removeEngagementFiles(paths: string[]) {
  await Promise.allSettled(paths.map((p) => r2DeleteObject(R2_PRIVATE_BUCKET, `engagement-files/${p}`)));
}

// Who a Synergy Meet was held with: another team or a PM Manager (both
// null for every other type). Checked with the service-role client since a
// Senior Manager can't read other teams.
async function resolveSynergyWith(
  parsed: { engagement_type?: string; synergy_with?: string },
  ownTeamId: string,
): Promise<{ synergy_team_id: string | null; synergy_user_id: string | null }> {
  const none = { synergy_team_id: null, synergy_user_id: null };
  if (parsed.engagement_type !== SYNERGY_MEET_TYPE) return none;
  const id = parsed.synergy_with;
  if (!id) throw new Error("Select who this Synergy Meet was with");
  if (id === ownTeamId) throw new Error("A Synergy Meet has to be with a different team");
  const admin = createAdminClient();
  const [{ data: team }, { data: pmManager }] = await Promise.all([
    admin.from("teams").select("id").eq("id", id).maybeSingle(),
    admin.from("users").select("id").eq("id", id).eq("role", "pm_manager").maybeSingle(),
  ]);
  if (team) return { ...none, synergy_team_id: id };
  if (pmManager) return { ...none, synergy_user_id: id };
  throw new Error("That team or PM Manager no longer exists");
}

// Senior Manager records an engagement meeting for their own team; an
// Administrator/PM Manager/LCP/Vice President can record one on a Team
// Leader's behalf by passing team_id explicitly (RLS enforces scoping).
// File fields carry Supabase Storage object paths — the files themselves
// were already uploaded client-side before this action runs.
export async function createEngagementMeeting(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(engagementMeetingFormSchema, values);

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

  const synergy = await resolveSynergyWith(parsed, teamId);

  const { data: meeting, error } = await supabase
    .from("engagement_meetings")
    .insert({
      team_id: teamId,
      ...synergy,
      meeting_date: parsed.meeting_date,
      meeting_time: parsed.meeting_time || null,
      engagement_type: parsed.engagement_type || null,
      agenda: parsed.agenda || null,
      qualitative_feedback: parsed.qualitative_feedback || null,
      agenda_image_url: parsed.agenda_image_path || null,
      presentation_url: parsed.presentation_path || null,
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

  // O2O is a one-on-one — only the one Junior Manager it was with gets an
  // attendance record (marked present), instead of defaulting every other
  // team member to unexcused_absence for a meeting that was never about
  // them.
  const attendanceRows =
    parsed.engagement_type === "O2O"
      ? parsed.o2o_member_id
        ? [{ engagement_meeting_id: meeting.id, team_member_id: parsed.o2o_member_id, status: "present" as const }]
        : []
      : (members ?? []).map((m) => ({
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
    // The explicit FK hint matters: meetings now reference teams twice
    // (team_id and synergy_team_id), so a bare `teams` embed is ambiguous.
    .select("*, engagement_meetings!inner(team_id, teams!engagement_meetings_team_id_fkey!inner(team_leader_id))")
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

async function authorizeEngagementMeetingActor(
  actor: CurrentUser,
  teamLeaderId: string,
  overrideReason: string | undefined,
) {
  const isOwner = actor.id === teamLeaderId;
  const isOverride =
    !isOwner && (ENGAGEMENT_OVERRIDE_ROLES as readonly string[]).includes(actor.role);
  if (!isOwner && !isOverride) {
    throw new Error("Only this team's Senior Manager or leadership can change this meeting");
  }
  if (isOverride && !overrideReason) {
    throw new Error("A reason is required when overriding a Team Leader's engagement record");
  }
  return isOverride;
}

// Edits an already-recorded meeting. Only the owning Senior Manager or
// leadership (ENGAGEMENT_OVERRIDE_ROLES) may edit; a leadership override
// always requires a reason. Screenshots are diffed against the existing
// rows so unrelated files aren't re-uploaded or orphaned in storage, and
// attendance is fully replaced from the submitted form since it's cheap
// (small per-meeting row count) and avoids guessing at an upsert key.
export async function updateEngagementMeeting(
  meetingId: string,
  values: unknown,
  overrideReason?: string,
) {
  const actor = await requireUser();
  const parsed = parseOrThrow(engagementMeetingFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("engagement_meetings")
    .select("*")
    .eq("id", meetingId)
    .single();
  if (!before) throw new Error("Meeting not found");

  const { data: team } = await supabase
    .from("teams")
    .select("team_leader_id")
    .eq("id", before.team_id)
    .single();
  if (!team) throw new Error("Team not found");

  const isOverride = await authorizeEngagementMeetingActor(actor, team.team_leader_id, overrideReason);

  const synergy = await resolveSynergyWith(parsed, before.team_id);

  const { data: updated, error } = await supabase
    .from("engagement_meetings")
    .update({
      ...synergy,
      meeting_date: parsed.meeting_date,
      meeting_time: parsed.meeting_time || null,
      engagement_type: parsed.engagement_type || null,
      agenda: parsed.agenda || null,
      qualitative_feedback: parsed.qualitative_feedback || null,
      agenda_image_url: parsed.agenda_image_path || null,
      presentation_url: parsed.presentation_path || null,
      mom_url: parsed.mom_path || null,
    })
    .eq("id", meetingId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  const { data: existingScreenshots } = await supabase
    .from("engagement_meeting_screenshots")
    .select("*")
    .eq("engagement_meeting_id", meetingId);

  const nextPaths = new Set(parsed.screenshot_paths);
  const existingPaths = new Set((existingScreenshots ?? []).map((s) => s.file_url));
  const toRemove = (existingScreenshots ?? []).filter((s) => !nextPaths.has(s.file_url));
  const toAdd = parsed.screenshot_paths.filter((p) => !existingPaths.has(p));

  if (toRemove.length > 0) {
    await supabase
      .from("engagement_meeting_screenshots")
      .delete()
      .in("id", toRemove.map((s) => s.id));
  }
  // Drop removed screenshots and any agenda/presentation/MoM file that was
  // replaced or cleared.
  const replaced = [
    [before.agenda_image_url, updated.agenda_image_url],
    [before.presentation_url, updated.presentation_url],
    [before.mom_url, updated.mom_url],
  ]
    .filter(([was, now]) => was && was !== now)
    .map(([was]) => was as string);
  await removeEngagementFiles([...toRemove.map((s) => s.file_url), ...replaced]);
  if (toAdd.length > 0) {
    const keptCount = (existingScreenshots?.length ?? 0) - toRemove.length;
    const { error: addError } = await supabase.from("engagement_meeting_screenshots").insert(
      toAdd.map((path, i) => ({
        engagement_meeting_id: meetingId,
        file_url: path,
        file_order: keptCount + i,
      })),
    );
    if (addError) throw new Error(addError.message);
  }

  const { data: members } = await supabase
    .from("team_members")
    .select("id")
    .eq("team_id", before.team_id)
    .eq("is_active", true);

  await supabase.from("engagement_attendance").delete().eq("engagement_meeting_id", meetingId);
  const attendanceRows =
    parsed.engagement_type === "O2O"
      ? parsed.o2o_member_id
        ? [{ engagement_meeting_id: meetingId, team_member_id: parsed.o2o_member_id, status: "present" as const }]
        : []
      : (members ?? []).map((m) => ({
          engagement_meeting_id: meetingId,
          team_member_id: m.id,
          status: parsed.attendance[m.id] ?? "unexcused_absence",
        }));
  if (attendanceRows.length > 0) {
    const { error: attendanceError } = await supabase
      .from("engagement_attendance")
      .insert(attendanceRows);
    if (attendanceError) throw new Error(attendanceError.message);
  }

  await logActivity({
    actor,
    module: "engagement_meetings",
    recordId: meetingId,
    action: "update",
    previousValue: before,
    newValue: updated,
    teamLeaderId: team.team_leader_id,
    reason: isOverride ? overrideReason : null,
  });

  revalidatePath("/engagement");
  revalidatePath(`/team-tracker/${before.team_id}`);
  return updated;
}

// Deletes a recorded meeting and everything tied to it — screenshots,
// attendance rows, and the meeting's own uploaded files — so nothing is
// left orphaned in storage. Same ownership/override rule as edit.
export async function deleteEngagementMeeting(meetingId: string, overrideReason?: string) {
  const actor = await requireUser();

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("engagement_meetings")
    .select("*")
    .eq("id", meetingId)
    .single();
  if (!before) throw new Error("Meeting not found");

  const { data: team } = await supabase
    .from("teams")
    .select("team_leader_id")
    .eq("id", before.team_id)
    .single();
  if (!team) throw new Error("Team not found");

  const isOverride = await authorizeEngagementMeetingActor(actor, team.team_leader_id, overrideReason);

  const { data: screenshots } = await supabase
    .from("engagement_meeting_screenshots")
    .select("file_url")
    .eq("engagement_meeting_id", meetingId);

  const filePaths = [
    ...(screenshots ?? []).map((s) => s.file_url),
    before.agenda_image_url,
    before.presentation_url,
    before.mom_url,
  ].filter((p): p is string => !!p);

  await supabase.from("engagement_meeting_screenshots").delete().eq("engagement_meeting_id", meetingId);
  await supabase.from("engagement_attendance").delete().eq("engagement_meeting_id", meetingId);

  const { error } = await supabase.from("engagement_meetings").delete().eq("id", meetingId);
  if (error) throw new Error(error.message);

  // Files go only once the meeting is really gone.
  await removeEngagementFiles(filePaths);

  await logActivity({
    actor,
    module: "engagement_meetings",
    recordId: meetingId,
    action: "delete",
    previousValue: before,
    teamLeaderId: team.team_leader_id,
    reason: isOverride ? overrideReason : null,
  });

  revalidatePath("/engagement");
  revalidatePath(`/team-tracker/${before.team_id}`);
}
