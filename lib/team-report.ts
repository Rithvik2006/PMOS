import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database.types";
import type { ReportPeriod } from "@/lib/report-period";
import { mondayOf } from "@/lib/week";
import { onlyMarkedForms, personKey, selectionStats, type SelectionStats } from "@/lib/applications/outcome";
import type { ParameterRow } from "@/lib/department-report";

// Everything the Team Report needs for one team and one period: the same
// measures as the Department Report, broken down by Junior Manager instead
// of by team. Reads through the caller's RLS client.

type SB = SupabaseClient<Database>;

export type MemberRow = {
  memberId: string;
  name: string;
  isActive: boolean;
  tasksAssigned: number;
  tasksDone: number;
  perfTarget: number;
  perfAchieved: number;
  // Engagements this person was marked on, and the ones they came to.
  engagementsMarked: number;
  engagementsAttended: number;
  rewardPoints: number;
  parameters: ParameterRow[];
};

export type TeamReportData = {
  team: { id: string; label: string; leader: string };
  department: { id: string; name: string };
  hr: { jms: number; joined: number; left: number };
  jmTasks: { assigned: number; done: number };
  // Tasks and targets set for this team's Senior Manager.
  smTasks: { assigned: number; done: number; items: { text: string; done: boolean; period: string }[] };
  tva: ParameterRow[];
  performance: ParameterRow[];
  engagements: {
    total: number;
    byType: { type: string; count: number }[];
    attendancePresent: number;
    attendanceTotal: number;
  };
  // Team totals include the Senior Manager's own rewards and strikes.
  rewards: { approvedEntries: number; approvedPoints: number; pending: number; rejected: number };
  strikes: number;
  internalRoles: { overall: SelectionStats; byForm: { title: string; stats: SelectionStats }[] };
  members: MemberRow[];
  // Trend buckets: one per week (week/month view) or per month (quarter view).
  trend: {
    labels: string[];
    taskCompletion: (number | null)[];
    engagements: number[];
    perfAchievedPct: (number | null)[];
  };
};

type TeamRaw = {
  id: string;
  name: string | null;
  is_active: boolean;
  team_leader_id: string;
  department_id: string;
  leader: { full_name: string } | null;
  team_building: { team_name: string | null } | { team_name: string | null }[] | null;
};

const TEAM_SELECT =
  "id, name, is_active, team_leader_id, department_id, leader:users!teams_team_leader_id_fkey(full_name), team_building(team_name)";

// Team labels the way the rest of TEA shows them: the team's chosen name,
// else "<Leader>'s team".
function teamLabel(t: TeamRaw) {
  const building = Array.isArray(t.team_building) ? t.team_building[0] : t.team_building;
  return building?.team_name?.trim() || t.name?.trim() || `${t.leader?.full_name ?? "—"}'s team`;
}

// The active teams of a department, for the report's team picker.
export async function listDepartmentTeams(supabase: SB, departmentId: string): Promise<{ id: string; label: string }[]> {
  const { data } = await supabase.from("teams").select(TEAM_SELECT).eq("department_id", departmentId).eq("is_active", true);
  return ((data ?? []) as unknown as TeamRaw[]).map((t) => ({ id: t.id, label: teamLabel(t) })).sort((a, b) => a.label.localeCompare(b.label));
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const weekOf = (date: string) => ymd(mondayOf(new Date(`${date}T00:00:00`)));
const monthOf = (date: string) => `${date.slice(0, 7)}-01`;

// An SM task / TVA row covers [period_date, +1 week|month); count it if
// that overlaps the report period.
function overlaps(periodType: string, periodDate: string, p: ReportPeriod) {
  const start = new Date(`${periodDate}T00:00:00`);
  const end = new Date(start);
  if (periodType === "weekly") end.setDate(end.getDate() + 7);
  else end.setMonth(end.getMonth() + 1);
  return ymd(start) < p.end && ymd(end) > p.start;
}

export async function getTeamReport(supabase: SB, teamId: string, period: ReportPeriod): Promise<TeamReportData | null> {
  const { data: teamRow } = await supabase.from("teams").select(TEAM_SELECT).eq("id", teamId).maybeSingle();
  if (!teamRow) return null;
  const team = teamRow as unknown as TeamRaw;
  const leaderId = team.team_leader_id;

  const [{ data: department }, { data: memberRows }] = await Promise.all([
    supabase.from("departments").select("id, name").eq("id", team.department_id).maybeSingle(),
    supabase.from("team_members").select("id, full_name, is_active, joined_at, left_at").eq("team_id", teamId),
  ]);
  if (!department) return null;
  const members = memberRows ?? [];
  const memberIds = members.map((m) => m.id);
  // .in() with no ids matches nothing, which is what an empty team needs.
  const idsOrNone = memberIds.length > 0 ? memberIds : ["00000000-0000-0000-0000-000000000000"];

  // created_at timestamps are compared on the IST calendar.
  const createdFrom = `${period.start}T00:00:00+05:30`;
  const createdTo = `${period.end}T00:00:00+05:30`;
  // SM tasks/TVA rows can start up to a month before the period and still overlap it.
  const lookback = new Date(`${period.start}T00:00:00`);
  lookback.setMonth(lookback.getMonth() - 1);
  const lookbackStr = ymd(lookback);

  const [
    { data: weeklyTasks },
    { data: perfRecords },
    { data: meetings },
    { data: memberRewards },
    { data: smRewards },
    { data: smTasks },
    { data: tvaRows },
    { data: memberStrikes },
    { data: smStrikes },
    { data: memberSubmissions },
    { data: smSubmissions },
  ] = await Promise.all([
    supabase.from("weekly_tasks").select("team_member_id, week_start_date, is_completed").in("team_member_id", idsOrNone).in("week_start_date", period.weeks),
    supabase
      .from("performance_records")
      .select("team_member_id, week_start_date, target, achieved, parameter:performance_parameters(parameter_name)")
      .in("team_member_id", idsOrNone)
      .in("week_start_date", period.weeks),
    supabase
      .from("engagement_meetings")
      .select("id, meeting_date, engagement_type")
      .eq("team_id", teamId)
      .gte("meeting_date", period.start)
      .lt("meeting_date", period.end),
    supabase.from("reward_entries").select("team_member_id, points, status").in("team_member_id", idsOrNone).gte("created_at", createdFrom).lt("created_at", createdTo),
    supabase.from("reward_entries").select("points, status").eq("user_id", leaderId).gte("created_at", createdFrom).lt("created_at", createdTo),
    supabase
      .from("sm_tasks")
      .select("task_text, is_completed, period_type, period_date")
      .eq("senior_manager_id", leaderId)
      .gte("period_date", lookbackStr)
      .lt("period_date", period.end),
    supabase
      .from("sm_tva_records")
      .select("parameter_name, target, achieved, period_type, period_date")
      .eq("senior_manager_id", leaderId)
      .gte("period_date", lookbackStr)
      .lt("period_date", period.end),
    supabase.from("strikes").select("id").in("team_member_id", idsOrNone).gte("created_at", createdFrom).lt("created_at", createdTo),
    supabase.from("strikes").select("id").eq("user_id", leaderId).gte("created_at", createdFrom).lt("created_at", createdTo),
    supabase
      .from("application_submissions")
      .select("id, application_id, user_id, team_member_id")
      .in("team_member_id", idsOrNone)
      .gte("submitted_at", createdFrom)
      .lt("submitted_at", createdTo),
    supabase
      .from("application_submissions")
      .select("id, application_id, user_id, team_member_id")
      .eq("user_id", leaderId)
      .gte("submitted_at", createdFrom)
      .lt("submitted_at", createdTo),
  ]);

  const meetingIds = (meetings ?? []).map((m) => m.id);
  const roleSubmissions = [...(memberSubmissions ?? []), ...(smSubmissions ?? [])];
  const submissionIds = roleSubmissions.map((s) => s.id);
  const applicationIds = [...new Set(roleSubmissions.map((s) => s.application_id))];
  const [{ data: attendance }, { data: roleOutcomes }, { data: roleApps }] = await Promise.all([
    meetingIds.length
      ? supabase.from("engagement_attendance").select("team_member_id, status").in("engagement_meeting_id", meetingIds)
      : Promise.resolve({ data: [] as { team_member_id: string; status: string }[] }),
    submissionIds.length
      ? supabase.from("application_submission_outcomes").select("submission_id, outcome").in("submission_id", submissionIds)
      : Promise.resolve({ data: [] as { submission_id: string; outcome: string }[] }),
    applicationIds.length
      ? supabase.from("applications").select("id, title").in("id", applicationIds)
      : Promise.resolve({ data: [] as { id: string; title: string }[] }),
  ]);

  // ---- Internal Roles applications from this team ----
  const roleOutcomeOf = new Map((roleOutcomes ?? []).map((o) => [o.submission_id, o.outcome]));
  const roleRows = roleSubmissions.map((s) => ({ applicationId: s.application_id, person: personKey(s), outcome: roleOutcomeOf.get(s.id) ?? null }));
  const internalRoles = {
    // Forms nobody has marked outcomes on yet don't count towards the ratio.
    overall: selectionStats(onlyMarkedForms(roleRows)),
    byForm: (roleApps ?? [])
      .map((a) => ({ title: a.title, stats: selectionStats(roleRows.filter((r) => r.applicationId === a.id)) }))
      .sort((a, b) => b.stats.applicants - a.stats.applicants || a.title.localeCompare(b.title)),
  };

  // ---- Junior Managers ----
  const rows = new Map<string, MemberRow>(
    members.map((m) => [
      m.id,
      {
        memberId: m.id,
        name: m.full_name,
        isActive: m.is_active,
        tasksAssigned: 0,
        tasksDone: 0,
        perfTarget: 0,
        perfAchieved: 0,
        engagementsMarked: 0,
        engagementsAttended: 0,
        rewardPoints: 0,
        parameters: [],
      },
    ]),
  );
  const inPeriod = (d: string | null) => !!d && d >= period.start && d < period.end;

  // ---- Trend buckets ----
  const byMonth = period.kind === "quarter";
  const buckets = byMonth ? period.months : period.weeks;
  const bucketOf = (date: string) => (byMonth ? monthOf(date) : weekOf(date));
  const bucket = new Map(buckets.map((b) => [b, { assigned: 0, done: 0, engagements: 0, target: 0, achieved: 0 }]));

  // ---- JM weekly tasks ----
  let jmAssigned = 0;
  let jmDone = 0;
  for (const t of weeklyTasks ?? []) {
    jmAssigned += 1;
    if (t.is_completed) jmDone += 1;
    const row = rows.get(t.team_member_id);
    if (row) {
      row.tasksAssigned += 1;
      if (t.is_completed) row.tasksDone += 1;
    }
    const b = bucket.get(bucketOf(t.week_start_date));
    if (b) {
      b.assigned += 1;
      if (t.is_completed) b.done += 1;
    }
  }

  // ---- Performance parameters ----
  const perf = new Map<string, ParameterRow>();
  for (const r of (perfRecords ?? []) as unknown as {
    team_member_id: string;
    week_start_date: string;
    target: number | null;
    achieved: number | null;
    parameter: { parameter_name: string } | null;
  }[]) {
    if (r.target === null && r.achieved === null) continue;
    const name = r.parameter?.parameter_name?.trim() || "Unnamed parameter";
    const target = Number(r.target ?? 0);
    const achieved = Number(r.achieved ?? 0);
    const total = perf.get(name.toLowerCase()) ?? { name, target: 0, achieved: 0, entries: 0 };
    total.target += target;
    total.achieved += achieved;
    total.entries += 1;
    perf.set(name.toLowerCase(), total);
    const row = rows.get(r.team_member_id);
    if (row) {
      row.perfTarget += target;
      row.perfAchieved += achieved;
      const existing = row.parameters.find((p) => p.name.toLowerCase() === name.toLowerCase());
      if (existing) {
        existing.target += target;
        existing.achieved += achieved;
        existing.entries += 1;
      } else {
        row.parameters.push({ name, target, achieved, entries: 1 });
      }
    }
    const b = bucket.get(bucketOf(r.week_start_date));
    if (b) {
      b.target += target;
      b.achieved += achieved;
    }
  }

  // ---- Engagements ----
  const byType = new Map<string, number>();
  for (const m of meetings ?? []) {
    const type = m.engagement_type?.trim() || "Other";
    byType.set(type, (byType.get(type) ?? 0) + 1);
    const b = bucket.get(bucketOf(m.meeting_date));
    if (b) b.engagements += 1;
  }
  let attendancePresent = 0;
  for (const a of attendance ?? []) {
    const came = a.status === "present" || a.status === "late";
    if (came) attendancePresent += 1;
    const row = rows.get(a.team_member_id);
    if (row) {
      row.engagementsMarked += 1;
      if (came) row.engagementsAttended += 1;
    }
  }

  // ---- Rewards ----
  const rewards = { approvedEntries: 0, approvedPoints: 0, pending: 0, rejected: 0 };
  const countReward = (status: string, points: number, memberId?: string | null) => {
    if (status === "approved") {
      rewards.approvedEntries += 1;
      rewards.approvedPoints += points;
      const row = rows.get(memberId ?? "");
      if (row) row.rewardPoints += points;
    } else if (status === "pending") rewards.pending += 1;
    else if (status === "rejected") rewards.rejected += 1;
  };
  for (const r of memberRewards ?? []) countReward(r.status, r.points, r.team_member_id);
  for (const r of smRewards ?? []) countReward(r.status, r.points);

  // ---- SM tasks & TVA ----
  const smTaskItems = (smTasks ?? [])
    .filter((t) => overlaps(t.period_type, t.period_date, period))
    .map((t) => ({ text: t.task_text, done: t.is_completed, period: `${t.period_type === "weekly" ? "Week of" : "Month of"} ${t.period_date}` }));
  const tva = new Map<string, ParameterRow>();
  for (const r of tvaRows ?? []) {
    if (!overlaps(r.period_type, r.period_date, period)) continue;
    const name = r.parameter_name?.trim() || "Unnamed target";
    const row = tva.get(name.toLowerCase()) ?? { name, target: 0, achieved: 0, entries: 0 };
    row.target += Number(r.target ?? 0);
    row.achieved += Number(r.achieved ?? 0);
    row.entries += 1;
    tva.set(name.toLowerCase(), row);
  }

  const sortedBuckets = buckets.map((b) => bucket.get(b)!);
  return {
    team: { id: team.id, label: teamLabel(team), leader: team.leader?.full_name ?? "—" },
    department,
    hr: {
      jms: members.filter((m) => m.is_active).length,
      joined: members.filter((m) => inPeriod(m.joined_at)).length,
      left: members.filter((m) => inPeriod(m.left_at)).length,
    },
    jmTasks: { assigned: jmAssigned, done: jmDone },
    smTasks: { assigned: smTaskItems.length, done: smTaskItems.filter((t) => t.done).length, items: smTaskItems },
    tva: [...tva.values()].sort((a, b) => a.name.localeCompare(b.name)),
    performance: [...perf.values()].sort((a, b) => a.name.localeCompare(b.name)),
    engagements: {
      total: (meetings ?? []).length,
      byType: [...byType.entries()].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count),
      attendancePresent,
      attendanceTotal: (attendance ?? []).length,
    },
    rewards,
    strikes: (memberStrikes ?? []).length + (smStrikes ?? []).length,
    internalRoles,
    // Everyone on the team now, plus anyone who has left but did something in this period.
    members: [...rows.values()]
      .filter((m) => m.isActive || m.tasksAssigned > 0 || m.perfTarget > 0 || m.perfAchieved > 0 || m.engagementsMarked > 0 || m.rewardPoints > 0)
      .sort((a, b) => a.name.localeCompare(b.name)),
    trend: {
      labels: buckets,
      taskCompletion: sortedBuckets.map((b) => (b.assigned ? Math.round((b.done / b.assigned) * 100) : null)),
      engagements: sortedBuckets.map((b) => b.engagements),
      perfAchievedPct: sortedBuckets.map((b) => (b.target ? Math.round((b.achieved / b.target) * 100) : null)),
    },
  };
}
