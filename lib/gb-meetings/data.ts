import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/types/database.types";

export type GbmAttendeeView = Tables<"gbm_attendees"> & {
  full_name: string;
  team_label: string;
};

export type GbmMeetingData = {
  meeting: Tables<"gbm_meetings">;
  departmentName: string;
  questions: Tables<"gbm_meeting_questions">[];
  attendees: GbmAttendeeView[];
  responses: Tables<"gbm_responses">[];
};

export function teamLabel(team: { name: string | null; leader: { full_name: string } | null } | null) {
  if (!team) return "No team";
  if (team.name?.trim()) return team.name.trim();
  return team.leader?.full_name ? `${team.leader.full_name}'s team` : "Unnamed team";
}

// Everything a GB Meeting page needs, read through RLS (org managers only).
export async function loadGbMeeting(meetingId: string): Promise<GbmMeetingData | null> {
  const supabase = await createClient();
  const { data: meeting } = await supabase
    .from("gbm_meetings")
    .select("*, department:departments(name)")
    .eq("id", meetingId)
    .maybeSingle();
  if (!meeting) return null;

  const [{ data: questions }, { data: attendees }, { data: responses }] = await Promise.all([
    supabase.from("gbm_meeting_questions").select("*").eq("meeting_id", meetingId).order("question_order"),
    supabase
      .from("gbm_attendees")
      .select(
        "*, team_member:team_members(full_name), team:teams(name, leader:users!teams_team_leader_id_fkey(full_name))",
      )
      .eq("meeting_id", meetingId),
    supabase.from("gbm_responses").select("*").eq("meeting_id", meetingId),
  ]);

  const { department, ...meetingRow } = meeting;
  const attendeeViews = (attendees ?? [])
    .map(({ team_member, team, ...a }) => ({
      ...a,
      full_name: team_member?.full_name ?? "Unknown member",
      team_label: teamLabel(team),
    }))
    .sort((x, y) => x.team_label.localeCompare(y.team_label) || x.full_name.localeCompare(y.full_name));

  return {
    meeting: meetingRow,
    departmentName: department?.name ?? "Unknown department",
    questions: questions ?? [],
    attendees: attendeeViews,
    responses: responses ?? [],
  };
}

// The same department's most recent finalized GBM before this one, for the
// "compared with last GBM" column.
export async function loadPreviousGbMeeting(meeting: Tables<"gbm_meetings">): Promise<GbmMeetingData | null> {
  const supabase = await createClient();
  const { data: candidates } = await supabase
    .from("gbm_meetings")
    .select("id, held_on, created_at")
    .eq("department_id", meeting.department_id)
    .eq("status", "finalized")
    .neq("id", meeting.id)
    .lte("held_on", meeting.held_on)
    .order("held_on", { ascending: false })
    .order("created_at", { ascending: false });
  const previous = (candidates ?? []).find(
    (m) => m.held_on < meeting.held_on || m.created_at < meeting.created_at,
  );
  return previous ? loadGbMeeting(previous.id) : null;
}

// Whether the AI summary of remarks is switched on (GB Meetings settings).
// Treated as off if the settings row can't be read, so nothing is sent to
// the AI service unless it's explicitly on.
export async function isGbAiSummaryEnabled(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("gbm_settings").select("ai_summary_enabled").eq("id", 1).maybeSingle();
  return data?.ai_summary_enabled ?? false;
}
