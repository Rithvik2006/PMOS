import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database.types";
import type { ReportPeriod } from "@/lib/report-period";
import { mondayOf } from "@/lib/week";
import { onlyMarkedForms, personKey, selectionStats, type SelectionStats } from "@/lib/applications/outcome";

// Everything the Department Report needs for one department and one
// period, loaded in a handful of parallel queries and aggregated in memory.
// Reads through the caller's RLS client (org managers see everything).

type SB = SupabaseClient<Database>;

export type TeamRow = {
  teamId: string;
  label: string;
  leader: string;
  activeJms: number;
  tasksAssigned: number;
  tasksDone: number;
  perfTarget: number;
  perfAchieved: number;
  engagements: number;
  rewardPoints: number;
  // This team's performance-parameter totals, by parameter.
  parameters: ParameterRow[];
};

export type ParameterRow = { name: string; target: number; achieved: number; entries: number };

export type DepartmentReportData = {
  department: { id: string; name: string };
  hr: {
    jms: number;
    sms: number;
    vps: number;
    vpNames: string[];
    joined: number; // JMs who joined during the period
    left: number; // JMs who left during the period
  };
  jmTasks: { assigned: number; done: number };
  smTasks: { assigned: number; done: number; items: { sm: string; text: string; done: boolean; period: string }[] };
  tva: ParameterRow[];
  performance: ParameterRow[];
  engagements: {
    total: number;
    byType: { type: string; count: number }[];
    attendancePresent: number;
    attendanceTotal: number;
  };
  rewards: { approvedEntries: number; approvedPoints: number; pending: number; rejected: number };
  strikes: number;
  gbms: { count: number; present: number; invited: number };
  // Internal Roles: this department's JMs/SMs who applied during the period,
  // and what happened (selection ratio).
  internalRoles: { overall: SelectionStats; byForm: { title: string; stats: SelectionStats }[] };
  teams: TeamRow[];
  // Trend buckets: one per week (week/month view) or per month (quarter view).
  trend: {
    labels: string[];
    taskCompletion: (number | null)[];
    engagements: number[];
    perfAchievedPct: (number | null)[];
  };
};

const chunk = <T,>(items: T[], size = 150): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

// Runs a query per chunk of ids and concatenates the rows.
async function inChunks<R>(ids: string[], run: (ids: string[]) => PromiseLike<{ data: R[] | null }>): Promise<R[]> {
  if (ids.length === 0) return [];
  const results = await Promise.all(chunk(ids).map((c) => run(c)));
  return results.flatMap((r) => r.data ?? []);
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const weekOf = (date: string) => ymd(mondayOf(new Date(`${date}T00:00:00`)));
const monthOf = (date: string) => `${date.slice(0, 7)}-01`;
// created_at timestamps are compared on the IST calendar.
const istRange = (p: ReportPeriod) => [`${p.start}T00:00:00+05:30`, `${p.end}T00:00:00+05:30`] as const;

// An SM task / TVA row covers [period_date, +1 week|month); count it if
// that overlaps the report period.
function overlaps(periodType: string, periodDate: string, p: ReportPeriod) {
  const start = new Date(`${periodDate}T00:00:00`);
  const end = new Date(start);
  if (periodType === "weekly") end.setDate(end.getDate() + 7);
  else end.setMonth(end.getMonth() + 1);
  return ymd(start) < p.end && ymd(end) > p.start;
}

export async function getDepartmentReport(
  supabase: SB,
  departmentId: string,
  period: ReportPeriod,
): Promise<DepartmentReportData | null> {
  const { data: department } = await supabase.from("departments").select("id, name").eq("id", departmentId).maybeSingle();
  if (!department) return null;

  const [{ data: teamRows }, { data: deptUsers }, { data: extraVps }] = await Promise.all([
    supabase
      .from("teams")
      .select("id, name, is_active, team_leader_id, leader:users!teams_team_leader_id_fkey(full_name), team_building(team_name)")
      .eq("department_id", departmentId),
    supabase
      .from("users")
      .select("id, full_name, role")
      .eq("department_id", departmentId)
      .eq("is_active", true)
      .in("role", ["senior_manager", "vice_president"]),
    supabase
      .from("user_departments")
      .select("user:users!inner(id, full_name, role, is_active)")
      .eq("department_id", departmentId),
  ]);

  const teamsRaw = (teamRows ?? []) as unknown as {
    id: string;
    name: string | null;
    is_active: boolean;
    team_leader_id: string;
    leader: { full_name: string } | null;
    team_building: { team_name: string | null } | { team_name: string | null }[] | null;
  }[];
  const teamIds = teamsRaw.map((t) => t.id);

  const members = await inChunks(teamIds, (ids) =>
    supabase.from("team_members").select("id, team_id, is_active, joined_at, left_at").in("team_id", ids),
  );
  const memberIds = members.map((m) => m.id);
  const teamOfMember = new Map(members.map((m) => [m.id, m.team_id]));

  const smIds = [
    ...new Set([
      ...teamsRaw.map((t) => t.team_leader_id),
      ...(deptUsers ?? []).filter((u) => u.role === "senior_manager").map((u) => u.id),
    ]),
  ];
  const teamOfLeader = new Map(teamsRaw.map((t) => [t.team_leader_id, t.id]));
  const [createdFrom, createdTo] = istRange(period);
  // SM tasks/TVA rows can start up to a month before the period and still overlap it.
  const lookback = new Date(`${period.start}T00:00:00`);
  lookback.setMonth(lookback.getMonth() - 1);
  const lookbackStr = ymd(lookback);

  const [
    weeklyTasks,
    perfRecords,
    meetings,
    memberRewards,
    smRewards,
    smTasks,
    tvaRows,
    memberStrikes,
    smStrikes,
    { data: gbmRows },
  ] = await Promise.all([
    inChunks(memberIds, (ids) =>
      supabase.from("weekly_tasks").select("team_member_id, week_start_date, is_completed").in("team_member_id", ids).in("week_start_date", period.weeks),
    ),
    inChunks(memberIds, (ids) =>
      supabase
        .from("performance_records")
        .select("team_member_id, week_start_date, target, achieved, parameter:performance_parameters(parameter_name)")
        .in("team_member_id", ids)
        .in("week_start_date", period.weeks),
    ),
    inChunks(teamIds, (ids) =>
      supabase
        .from("engagement_meetings")
        .select("id, team_id, meeting_date, engagement_type")
        .in("team_id", ids)
        .gte("meeting_date", period.start)
        .lt("meeting_date", period.end),
    ),
    inChunks(memberIds, (ids) =>
      supabase.from("reward_entries").select("team_member_id, points, status").in("team_member_id", ids).gte("created_at", createdFrom).lt("created_at", createdTo),
    ),
    inChunks(smIds, (ids) =>
      supabase.from("reward_entries").select("user_id, points, status").in("user_id", ids).gte("created_at", createdFrom).lt("created_at", createdTo),
    ),
    inChunks(smIds, (ids) =>
      supabase
        .from("sm_tasks")
        .select("senior_manager_id, task_text, is_completed, period_type, period_date")
        .in("senior_manager_id", ids)
        .gte("period_date", lookbackStr)
        .lt("period_date", period.end),
    ),
    inChunks(smIds, (ids) =>
      supabase
        .from("sm_tva_records")
        .select("senior_manager_id, parameter_name, target, achieved, period_type, period_date")
        .in("senior_manager_id", ids)
        .gte("period_date", lookbackStr)
        .lt("period_date", period.end),
    ),
    inChunks(memberIds, (ids) =>
      supabase.from("strikes").select("id").in("team_member_id", ids).gte("created_at", createdFrom).lt("created_at", createdTo),
    ),
    inChunks(smIds, (ids) => supabase.from("strikes").select("id").in("user_id", ids).gte("created_at", createdFrom).lt("created_at", createdTo)),
    supabase
      .from("gbm_meetings")
      .select("id, attendees:gbm_attendees(is_present)")
      .eq("department_id", departmentId)
      .gte("held_on", period.start)
      .lt("held_on", period.end),
  ]);

  // ---- Internal Roles applications from this department ----
  const roleSubmissions = [
    ...(await inChunks(memberIds, (ids) =>
      supabase
        .from("application_submissions")
        .select("id, application_id, user_id, team_member_id")
        .in("team_member_id", ids)
        .gte("submitted_at", createdFrom)
        .lt("submitted_at", createdTo),
    )),
    ...(await inChunks(smIds, (ids) =>
      supabase
        .from("application_submissions")
        .select("id, application_id, user_id, team_member_id")
        .in("user_id", ids)
        .gte("submitted_at", createdFrom)
        .lt("submitted_at", createdTo),
    )),
  ];
  const [roleOutcomes, roleApps] = await Promise.all([
    inChunks(
      roleSubmissions.map((s) => s.id),
      (ids) => supabase.from("application_submission_outcomes").select("submission_id, outcome").in("submission_id", ids),
    ),
    inChunks([...new Set(roleSubmissions.map((s) => s.application_id))], (ids) =>
      supabase.from("applications").select("id, title").in("id", ids),
    ),
  ]);
  const roleOutcomeOf = new Map(roleOutcomes.map((o) => [o.submission_id, o.outcome]));
  const roleRows = roleSubmissions.map((s) => ({
    applicationId: s.application_id,
    person: personKey(s),
    outcome: roleOutcomeOf.get(s.id) ?? null,
  }));
  const internalRoles = {
    // Forms nobody has marked outcomes on yet don't count towards the ratio.
    overall: selectionStats(onlyMarkedForms(roleRows)),
    byForm: roleApps
      .map((a) => ({ title: a.title, stats: selectionStats(roleRows.filter((r) => r.applicationId === a.id)) }))
      .sort((a, b) => b.stats.applicants - a.stats.applicants || a.title.localeCompare(b.title)),
  };

  const attendance = await inChunks(
    meetings.map((m) => m.id),
    (ids) => supabase.from("engagement_attendance").select("engagement_meeting_id, status").in("engagement_meeting_id", ids),
  );

  // ---- HR size ----
  const vpMap = new Map<string, string>();
  for (const u of deptUsers ?? []) if (u.role === "vice_president") vpMap.set(u.id, u.full_name);
  for (const row of (extraVps ?? []) as unknown as { user: { id: string; full_name: string; role: string; is_active: boolean } | null }[]) {
    if (row.user && row.user.role === "vice_president" && row.user.is_active) vpMap.set(row.user.id, row.user.full_name);
  }
  const activeTeams = teamsRaw.filter((t) => t.is_active);
  const activeJms = members.filter((m) => m.is_active);
  const inPeriod = (d: string | null) => !!d && d >= period.start && d < period.end;

  // ---- Teams ----
  const teams = new Map<string, TeamRow>();
  for (const t of teamsRaw) {
    const building = Array.isArray(t.team_building) ? t.team_building[0] : t.team_building;
    const leader = t.leader?.full_name ?? "—";
    teams.set(t.id, {
      teamId: t.id,
      label: building?.team_name?.trim() || t.name?.trim() || `${leader}'s team`,
      leader,
      activeJms: 0,
      tasksAssigned: 0,
      tasksDone: 0,
      perfTarget: 0,
      perfAchieved: 0,
      engagements: 0,
      rewardPoints: 0,
      parameters: [],
    });
  }
  for (const m of activeJms) {
    const team = teams.get(m.team_id);
    if (team) team.activeJms += 1;
  }

  // ---- Trend buckets ----
  const byMonth = period.kind === "quarter";
  const buckets = byMonth ? period.months : period.weeks;
  const bucketOf = (date: string) => (byMonth ? monthOf(date) : weekOf(date));
  const bucket = new Map(buckets.map((b) => [b, { assigned: 0, done: 0, engagements: 0, target: 0, achieved: 0 }]));

  // ---- JM weekly tasks ----
  let jmAssigned = 0;
  let jmDone = 0;
  for (const t of weeklyTasks) {
    jmAssigned += 1;
    if (t.is_completed) jmDone += 1;
    const team = teams.get(teamOfMember.get(t.team_member_id) ?? "");
    if (team) {
      team.tasksAssigned += 1;
      if (t.is_completed) team.tasksDone += 1;
    }
    const b = bucket.get(bucketOf(t.week_start_date));
    if (b) {
      b.assigned += 1;
      if (t.is_completed) b.done += 1;
    }
  }

  // ---- Performance parameters ----
  const perf = new Map<string, ParameterRow>();
  for (const r of perfRecords as unknown as {
    team_member_id: string;
    week_start_date: string;
    target: number | null;
    achieved: number | null;
    parameter: { parameter_name: string } | null;
  }[]) {
    if (r.target === null && r.achieved === null) continue;
    const name = r.parameter?.parameter_name?.trim() || "Unnamed parameter";
    const row = perf.get(name.toLowerCase()) ?? { name, target: 0, achieved: 0, entries: 0 };
    row.target += Number(r.target ?? 0);
    row.achieved += Number(r.achieved ?? 0);
    row.entries += 1;
    perf.set(name.toLowerCase(), row);
    const team = teams.get(teamOfMember.get(r.team_member_id) ?? "");
    if (team) {
      team.perfTarget += Number(r.target ?? 0);
      team.perfAchieved += Number(r.achieved ?? 0);
      const existing = team.parameters.find((p) => p.name.toLowerCase() === name.toLowerCase());
      if (existing) {
        existing.target += Number(r.target ?? 0);
        existing.achieved += Number(r.achieved ?? 0);
        existing.entries += 1;
      } else {
        team.parameters.push({ name, target: Number(r.target ?? 0), achieved: Number(r.achieved ?? 0), entries: 1 });
      }
    }
    const b = bucket.get(bucketOf(r.week_start_date));
    if (b) {
      b.target += Number(r.target ?? 0);
      b.achieved += Number(r.achieved ?? 0);
    }
  }

  // ---- Engagements ----
  const byType = new Map<string, number>();
  for (const m of meetings) {
    const type = m.engagement_type?.trim() || "Other";
    byType.set(type, (byType.get(type) ?? 0) + 1);
    const team = teams.get(m.team_id);
    if (team) team.engagements += 1;
    const b = bucket.get(bucketOf(m.meeting_date));
    if (b) b.engagements += 1;
  }
  const attendancePresent = attendance.filter((a) => a.status === "present" || a.status === "late").length;

  // ---- Rewards ----
  const rewards = { approvedEntries: 0, approvedPoints: 0, pending: 0, rejected: 0 };
  const countReward = (status: string, points: number, teamId: string | undefined) => {
    if (status === "approved") {
      rewards.approvedEntries += 1;
      rewards.approvedPoints += points;
      const team = teams.get(teamId ?? "");
      if (team) team.rewardPoints += points;
    } else if (status === "pending") rewards.pending += 1;
    else if (status === "rejected") rewards.rejected += 1;
  };
  for (const r of memberRewards) countReward(r.status, r.points, teamOfMember.get(r.team_member_id ?? ""));
  for (const r of smRewards) countReward(r.status, r.points, teamOfLeader.get(r.user_id ?? ""));

  // ---- SM tasks & TVA ----
  const smName = new Map<string, string>();
  for (const t of teamsRaw) smName.set(t.team_leader_id, t.leader?.full_name ?? "—");
  for (const u of deptUsers ?? []) smName.set(u.id, u.full_name);
  const smTaskItems = smTasks
    .filter((t) => overlaps(t.period_type, t.period_date, period))
    .map((t) => ({
      sm: smName.get(t.senior_manager_id) ?? "—",
      text: t.task_text,
      done: t.is_completed,
      period: `${t.period_type === "weekly" ? "Week of" : "Month of"} ${t.period_date}`,
    }))
    .sort((a, b) => a.sm.localeCompare(b.sm));
  const tva = new Map<string, ParameterRow>();
  for (const r of tvaRows) {
    if (!overlaps(r.period_type, r.period_date, period)) continue;
    const name = r.parameter_name?.trim() || "Unnamed target";
    const row = tva.get(name.toLowerCase()) ?? { name, target: 0, achieved: 0, entries: 0 };
    row.target += Number(r.target ?? 0);
    row.achieved += Number(r.achieved ?? 0);
    row.entries += 1;
    tva.set(name.toLowerCase(), row);
  }

  const gbms = { count: 0, present: 0, invited: 0 };
  for (const g of (gbmRows ?? []) as { attendees: { is_present: boolean }[] }[]) {
    gbms.count += 1;
    gbms.invited += g.attendees.length;
    gbms.present += g.attendees.filter((a) => a.is_present).length;
  }

  const sortedBuckets = buckets.map((b) => bucket.get(b)!);
  return {
    department,
    hr: {
      jms: activeJms.length,
      sms: activeTeams.length,
      vps: vpMap.size,
      vpNames: [...vpMap.values()].sort(),
      joined: members.filter((m) => inPeriod(m.joined_at)).length,
      left: members.filter((m) => inPeriod(m.left_at)).length,
    },
    jmTasks: { assigned: jmAssigned, done: jmDone },
    smTasks: { assigned: smTaskItems.length, done: smTaskItems.filter((t) => t.done).length, items: smTaskItems },
    tva: [...tva.values()].sort((a, b) => a.name.localeCompare(b.name)),
    performance: [...perf.values()].sort((a, b) => a.name.localeCompare(b.name)),
    engagements: {
      total: meetings.length,
      byType: [...byType.entries()].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count),
      attendancePresent,
      attendanceTotal: attendance.length,
    },
    rewards,
    strikes: memberStrikes.length + smStrikes.length,
    gbms,
    internalRoles,
    teams: [...teams.values()]
      .filter((t) => t.activeJms > 0 || t.tasksAssigned > 0 || t.engagements > 0 || t.perfTarget > 0 || t.perfAchieved > 0)
      .sort((a, b) => a.label.localeCompare(b.label)),
    trend: {
      labels: buckets,
      taskCompletion: sortedBuckets.map((b) => (b.assigned ? Math.round((b.done / b.assigned) * 100) : null)),
      engagements: sortedBuckets.map((b) => b.engagements),
      perfAchievedPct: sortedBuckets.map((b) => (b.target ? Math.round((b.achieved / b.target) * 100) : null)),
    },
  };
}
