import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database.types";
import { mondayOf } from "@/lib/week";

type SB = SupabaseClient<Database>;

export const TREND_WEEKS = 6;

export type WeeklyCounts = {
  assigned: number; // weekly tasks assigned to the team's JMs
  done: number; // ...of which completed
  target: number; // sum of performance targets
  achieved: number; // sum of performance achieved
  meetings: number; // engagement meetings the team held
  present: number; // attendance rows marked present/late
  attendanceTotal: number;
};

export type MemberDetail = {
  id: string;
  name: string;
  tasks: { text: string; done: boolean }[];
  records: { parameter: string; target: number | null; achieved: number | null }[];
  comment: string | null;
};

export type TeamReport = {
  teamId: string;
  teamLeader: string;
  teamName: string | null;
  departmentId: string;
  department: string;
  memberCount: number;
  // Last TREND_WEEKS weeks (keyed by Monday), selected week last.
  weekly: Record<string, WeeklyCounts>;
  // Selected week only.
  rewardPoints: number;
  meetingTypes: string[];
  members: MemberDetail[];
};

export type WeeklyReport = {
  weeks: string[]; // ascending Mondays, last one is the selected week
  selected: string;
  teams: TeamReport[];
};

const empty = (): WeeklyCounts => ({
  assigned: 0,
  done: 0,
  target: 0,
  achieved: 0,
  meetings: 0,
  present: 0,
  attendanceTotal: 0,
});

function toDateOnly(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function shiftWeek(weekStart: string, weeks: number): string {
  const d = new Date(weekStart + "T00:00:00");
  d.setDate(d.getDate() + weeks * 7);
  return toDateOnly(d);
}

// Normalises any date string to the Monday of its week.
export function normalizeWeek(input: string | undefined, fallback: string): string {
  if (!input || !/^\d{4}-\d{2}-\d{2}$/.test(input)) return fallback;
  const d = new Date(input + "T00:00:00");
  return Number.isNaN(d.getTime()) ? fallback : toDateOnly(mondayOf(d));
}

const weekOfDate = (date: string) => toDateOnly(mondayOf(new Date(date + "T00:00:00")));

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

// Everything the org-manager weekly report needs, in one pass: per-team
// counts for the selected week and the weeks before it (for trends), plus
// per-Junior-Manager detail for the selected week. Reads with the caller's
// client, so a Vice President only ever gets their own department's teams.
export async function getWeeklyReport(supabase: SB, selected: string): Promise<WeeklyReport> {
  const weeks = Array.from({ length: TREND_WEEKS }, (_, i) => shiftWeek(selected, i - (TREND_WEEKS - 1)));
  const rangeStart = weeks[0];
  const rangeEnd = shiftWeek(selected, 1); // exclusive

  const { data: teamRows } = await supabase
    .from("teams")
    .select(
      "id, department_id, team_leader:users!teams_team_leader_id_fkey(full_name), department:departments!teams_department_id_fkey(name), team_building(team_name)",
    )
    .eq("is_active", true);
  const teamsRaw = (teamRows ?? []) as unknown as {
    id: string;
    department_id: string;
    team_leader: { full_name: string } | null;
    department: { name: string } | null;
    team_building: { team_name: string | null } | { team_name: string | null }[] | null;
  }[];
  const teamIds = teamsRaw.map((t) => t.id);
  if (teamIds.length === 0) return { weeks, selected, teams: [] };

  const { data: memberRows } = await supabase
    .from("team_members")
    .select("id, full_name, team_id")
    .in("team_id", teamIds)
    .eq("is_active", true)
    .order("full_name");
  const members = memberRows ?? [];
  const memberIds = members.map((m) => m.id);
  const teamOfMember = new Map(members.map((m) => [m.id, m.team_id]));

  const [{ data: tasks }, { data: records }, { data: comments }, { data: meetings }, { data: rewards }] =
    memberIds.length === 0
      ? [{ data: [] }, { data: [] }, { data: [] }, { data: [] }, { data: [] }]
      : await Promise.all([
          supabase
            .from("weekly_tasks")
            .select("team_member_id, week_start_date, task_text, is_completed, task_order")
            .in("team_member_id", memberIds)
            .in("week_start_date", weeks)
            .order("task_order"),
          supabase
            .from("performance_records")
            .select("team_member_id, week_start_date, parameter_id, target, achieved")
            .in("team_member_id", memberIds)
            .in("week_start_date", weeks),
          supabase
            .from("performance_week_comments")
            .select("team_member_id, comment")
            .in("team_member_id", memberIds)
            .eq("week_start_date", selected),
          supabase
            .from("engagement_meetings")
            .select("id, team_id, meeting_date, engagement_type")
            .in("team_id", teamIds)
            .gte("meeting_date", rangeStart)
            .lt("meeting_date", rangeEnd),
          supabase
            .from("reward_entries")
            .select("team_member_id, points")
            .in("team_member_id", memberIds)
            .neq("status", "rejected")
            .gte("created_at", `${selected}T00:00:00+05:30`)
            .lt("created_at", `${rangeEnd}T00:00:00+05:30`),
        ]);

  const parameterIds = [...new Set((records ?? []).filter((r) => r.week_start_date === selected).map((r) => r.parameter_id))];
  const { data: parameters } =
    parameterIds.length > 0
      ? await supabase.from("performance_parameters").select("id, parameter_name").in("id", parameterIds)
      : { data: [] as { id: string; parameter_name: string }[] };
  const parameterName = new Map((parameters ?? []).map((p) => [p.id, p.parameter_name]));

  const meetingList = meetings ?? [];
  const attendanceRows = (
    await Promise.all(
      chunk(
        meetingList.map((m) => m.id),
        80,
      ).map(async (ids) => {
        const { data } = await supabase
          .from("engagement_attendance")
          .select("engagement_meeting_id, status")
          .in("engagement_meeting_id", ids);
        return data ?? [];
      }),
    )
  ).flat();

  const teams: TeamReport[] = teamsRaw.map((t) => {
    const building = Array.isArray(t.team_building) ? t.team_building[0] : t.team_building;
    const weekly: Record<string, WeeklyCounts> = Object.fromEntries(weeks.map((w) => [w, empty()]));
    return {
      teamId: t.id,
      teamLeader: t.team_leader?.full_name ?? "—",
      teamName: building?.team_name?.trim() || null,
      departmentId: t.department_id,
      department: t.department?.name ?? "—",
      memberCount: 0,
      weekly,
      rewardPoints: 0,
      meetingTypes: [],
      members: [],
    };
  });
  const teamById = new Map(teams.map((t) => [t.teamId, t]));

  const memberDetail = new Map<string, MemberDetail>();
  for (const m of members) {
    const team = teamById.get(m.team_id);
    if (!team) continue;
    team.memberCount += 1;
    const detail: MemberDetail = { id: m.id, name: m.full_name, tasks: [], records: [], comment: null };
    memberDetail.set(m.id, detail);
    team.members.push(detail);
  }

  for (const t of tasks ?? []) {
    const team = teamById.get(teamOfMember.get(t.team_member_id) ?? "");
    if (!team) continue;
    const counts = team.weekly[t.week_start_date];
    if (counts) {
      counts.assigned += 1;
      if (t.is_completed) counts.done += 1;
    }
    if (t.week_start_date === selected) {
      memberDetail.get(t.team_member_id)?.tasks.push({ text: t.task_text, done: t.is_completed });
    }
  }

  for (const r of records ?? []) {
    const team = teamById.get(teamOfMember.get(r.team_member_id) ?? "");
    if (!team) continue;
    const counts = team.weekly[r.week_start_date];
    if (counts) {
      counts.target += r.target ?? 0;
      counts.achieved += r.achieved ?? 0;
    }
    if (r.week_start_date === selected && (r.target !== null || r.achieved !== null)) {
      memberDetail.get(r.team_member_id)?.records.push({
        parameter: parameterName.get(r.parameter_id) ?? "Parameter",
        target: r.target,
        achieved: r.achieved,
      });
    }
  }

  for (const c of comments ?? []) {
    const detail = memberDetail.get(c.team_member_id);
    if (detail && c.comment?.trim()) detail.comment = c.comment.trim();
  }

  const meetingTeam = new Map<string, { teamId: string; week: string }>();
  for (const m of meetingList) {
    const team = teamById.get(m.team_id);
    if (!team) continue;
    const week = weekOfDate(m.meeting_date);
    meetingTeam.set(m.id, { teamId: m.team_id, week });
    const counts = team.weekly[week];
    if (counts) counts.meetings += 1;
    if (week === selected && m.engagement_type && !team.meetingTypes.includes(m.engagement_type)) {
      team.meetingTypes.push(m.engagement_type);
    }
  }
  for (const a of attendanceRows) {
    const ref = meetingTeam.get(a.engagement_meeting_id);
    const counts = ref ? teamById.get(ref.teamId)?.weekly[ref.week] : undefined;
    if (!counts) continue;
    counts.attendanceTotal += 1;
    if (a.status === "present" || a.status === "late") counts.present += 1;
  }

  for (const r of rewards ?? []) {
    const team = teamById.get(teamOfMember.get(r.team_member_id ?? "") ?? "");
    if (team) team.rewardPoints += r.points;
  }

  teams.sort((a, b) => a.department.localeCompare(b.department) || a.teamLeader.localeCompare(b.teamLeader));
  return { weeks, selected, teams };
}
