import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database.types";
import { currentPeriod, shiftPeriod } from "@/lib/period";

type SB = SupabaseClient<Database>;

// Shared building blocks for the dashboard's widgets (org-manager, VP, and
// Senior Manager variants) — grouped in one file since every widget here is
// "aggregate some real table into a small chart/list", not its own feature.

export type DistributionBar = { label: string; value: number };

// Active Junior Manager headcount per department, org-wide — the
// Administrator/LCP/PM Manager/People-Management-VP "Department
// Distribution" chart.
export async function getDepartmentDistribution(supabase: SB): Promise<DistributionBar[]> {
  const [{ data: departments }, { data: teams }] = await Promise.all([
    supabase.from("departments").select("id, name").eq("is_active", true),
    supabase.from("teams").select("id, department_id"),
  ]);

  const teamIds = (teams ?? []).map((t) => t.id);
  const { data: members } =
    teamIds.length > 0
      ? await supabase.from("team_members").select("team_id").in("team_id", teamIds).eq("is_active", true)
      : { data: [] as { team_id: string }[] };

  const departmentIdByTeam = new Map((teams ?? []).map((t) => [t.id, t.department_id]));
  const countByDepartment = new Map<string, number>();
  for (const m of members ?? []) {
    const deptId = departmentIdByTeam.get(m.team_id);
    if (deptId) countByDepartment.set(deptId, (countByDepartment.get(deptId) ?? 0) + 1);
  }

  return (departments ?? [])
    .map((d) => ({ label: d.name, value: countByDepartment.get(d.id) ?? 0 }))
    .sort((a, b) => b.value - a.value);
}

// Active Junior Manager headcount per team (i.e. per Senior Manager),
// scoped to a VP's own department(s) — the VP "Team Distribution" chart.
export async function getTeamDistribution(supabase: SB, departmentIds: string[]): Promise<DistributionBar[]> {
  if (departmentIds.length === 0) return [];

  const { data: teams } = await supabase
    .from("teams")
    .select("id, team_leader:users!teams_team_leader_id_fkey(full_name)")
    .in("department_id", departmentIds);

  const teamIds = (teams ?? []).map((t) => t.id);
  const { data: members } =
    teamIds.length > 0
      ? await supabase.from("team_members").select("team_id").in("team_id", teamIds).eq("is_active", true)
      : { data: [] as { team_id: string }[] };

  const countByTeam = new Map<string, number>();
  for (const m of members ?? []) countByTeam.set(m.team_id, (countByTeam.get(m.team_id) ?? 0) + 1);

  return (teams ?? [])
    .map((t) => ({ label: t.team_leader?.full_name ?? "Unassigned team", value: countByTeam.get(t.id) ?? 0 }))
    .sort((a, b) => b.value - a.value);
}

// Current-period leadership-stage headcount for one Senior Manager's own
// team — the SM "Leadership Stage" chart. A member with no row yet for
// this period lands in its own "Not set" bucket rather than being dropped.
export async function getLeadershipStageDistribution(
  supabase: SB,
  teamId: string,
  period: string = currentPeriod(),
): Promise<DistributionBar[]> {
  const { data: members } = await supabase
    .from("team_members")
    .select("id")
    .eq("team_id", teamId)
    .eq("is_active", true);
  const memberIds = (members ?? []).map((m) => m.id);

  const { data: tracking } =
    memberIds.length > 0
      ? await supabase
          .from("leadership_tracking")
          .select("team_member_id, stage")
          .in("team_member_id", memberIds)
          .eq("period", period)
      : { data: [] as { team_member_id: string; stage: number }[] };

  const countByStage = new Map<number, number>();
  for (const t of tracking ?? []) countByStage.set(t.stage, (countByStage.get(t.stage) ?? 0) + 1);
  const trackedCount = new Set((tracking ?? []).map((t) => t.team_member_id)).size;
  const notSet = memberIds.length - trackedCount;

  const bars = [...countByStage.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([stage, value]) => ({ label: `Stage ${stage}`, value }));
  if (notSet > 0) bars.push({ label: "Not set", value: notSet });
  return bars;
}

export type UpcomingEvent = {
  id: string;
  title: string;
  event_date: string;
  event_time: string | null;
  mode: string;
  location_detail: string | null;
};

// RLS on calendar_events already scopes which events a viewer can see by
// their role/visibility (same query shape as the Calendar page itself) —
// nothing extra to filter here.
export async function getUpcomingEvents(supabase: SB, limit = 4): Promise<UpcomingEvent[]> {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const { data } = await supabase
    .from("calendar_events")
    .select("id, title, event_date, event_time, mode, location_detail")
    .gte("event_date", todayStr)
    .order("event_date", { ascending: true })
    .order("event_time", { ascending: true, nullsFirst: true })
    .limit(limit);

  return data ?? [];
}

export type ActivitySummary = { id: string; actorName: string; description: string; createdAt: string };

const MODULE_LABEL: Record<string, string> = {
  team_members: "a Junior Manager",
  team_pdps: "a PDP",
  team_pdp_quarters: "a PDP quarter",
  team_pdp_action_steps: "a PDP action step",
  team_building: "a team's identity",
  audit_cycles: "an audit cycle",
  audit_cycle_resources: "an audit resource",
  audit_deadline_extensions: "an audit deadline extension",
  audit_exemptions: "an audit exemption",
  audit_questions: "an audit question",
  audit_requirements: "an audit requirement",
  audit_results: "an audit result",
  audit_submissions: "an audit submission",
  calendar_events: "a calendar event",
  departments: "a department",
  engagement_attendance: "engagement attendance",
  engagement_meetings: "an engagement meeting",
  gcp_entries: "a Good Case Practice",
  hierarchy: "the org hierarchy",
  ixp_tracking: "iXP tracking",
  leadership_tracking: "a leadership stage",
  lec_implementation: "LEC implementation",
  lec_phases: "an LEC phase",
  mb_identity: "the MB Identity",
  membership_status: "a membership status",
  peer_questions: "a peer recognition question",
  peer_responses: "a peer recognition response",
  performance_parameters: "a performance parameter",
  performance_records: "a performance record",
  personal_details: "personal details",
  personal_pdps: "a personal PDP",
  reward_entries: "a reward entry",
  reward_task_categories: "a reward category",
  reward_tasks: "a reward task",
  sm_tasks: "a task",
  sm_tva_records: "a target/achieved record",
  strikes: "a strike",
  users: "a user",
  weekly_tasks: "a weekly task",
};

const ACTION_VERB: Record<string, string> = {
  create: "added",
  update: "updated",
  delete: "removed",
  assign: "assigned",
  archive: "archived",
};

function describeActivity(module: string, action: string): string {
  const verb = ACTION_VERB[action] ?? action;
  const noun = MODULE_LABEL[module] ?? module.replace(/_/g, " ");
  return `${verb} ${noun}`;
}

// `teamLeaderId` mirrors the Activity Log page's own scoping — every row
// is already tagged with the owning Senior Manager (whether the actor was
// the SM or one of their Junior Managers), so passing it here gives a
// Senior Manager exactly "their own activity + their team's" for free.
export async function getRecentActivity(
  supabase: SB,
  opts: { teamLeaderId?: string; limit?: number } = {},
): Promise<ActivitySummary[]> {
  let query = supabase
    .from("activity_logs")
    .select("id, created_at, module, action, actor:users!activity_logs_actor_user_id_fkey(full_name)")
    .order("created_at", { ascending: false })
    .limit(opts.limit ?? 5);
  if (opts.teamLeaderId) query = query.eq("team_leader_id", opts.teamLeaderId);

  const { data } = await query;
  return (data ?? []).map((r) => ({
    id: r.id,
    actorName: r.actor?.full_name ?? "Someone",
    description: describeActivity(r.module, r.action),
    createdAt: r.created_at,
  }));
}

export type GrowthPoint = { period: string; label: string; count: number };

// Total active headcount at the end of each of the last 6 months: every
// person in the organisation (Senior/Junior Managers, VPs, administrators,
// LCP, PM managers), not just roster members. Junior Managers are counted
// once via their team_members row even if they also have a login. Someone
// counts from the month they joined until the month they left (terminated
// or resigned), so headcount drops when people leave. Scoped to a VP's
// teams/departments when given, org-wide when omitted. There's no
// historical snapshot table, so joins/leaves are read from joined_at /
// created_at and left_at (falling back to updated_at for users disabled
// before left_at existed).
export type MembershipPerson = {
  name: string;
  // "Junior Manager", "Senior Manager / Team Leader", "Vice President", …
  label: string;
  // Department (and team leader for Junior Managers) so a name is placeable.
  detail: string | null;
  // Just the department name, for grouping — `detail` above also carries the
  // team leader for JMs, which isn't something to group by.
  department: string | null;
  joined: string;
  left: string | null;
};

const PERSON_ROLE_LABEL: Record<string, string> = {
  administrator: "Administrator",
  lcp: "Local Committee President",
  vice_president: "Vice President",
  pm_manager: "PM Manager",
  senior_manager: "Senior Manager / Team Leader",
};

async function loadMembershipPeople(
  supabase: SB,
  scope?: { teamIds: string[]; departmentIds: string[] },
): Promise<MembershipPerson[]> {
  let memberQuery = supabase
    .from("team_members")
    .select(
      "full_name, joined_at, left_at, is_active, updated_at, team:teams(department:departments!teams_department_id_fkey(name), team_leader:users!teams_team_leader_id_fkey(full_name))",
    )
    .eq("exclude_from_growth", false);
  let userQuery = supabase
    .from("users")
    .select("full_name, role, created_at, left_at, is_active, updated_at, department:departments!users_department_id_fkey(name)")
    .neq("role", "junior_manager")
    .eq("exclude_from_growth", false);
  if (scope) {
    memberQuery = memberQuery.in("team_id", scope.teamIds.length > 0 ? scope.teamIds : [NO_ID]);
    userQuery = userQuery.in("department_id", scope.departmentIds.length > 0 ? scope.departmentIds : [NO_ID]);
  }
  const [{ data: members }, { data: users }] = await Promise.all([memberQuery, userQuery]);

  return [
    ...(members ?? []).map((m) => ({
      name: m.full_name,
      label: "Junior Manager",
      detail: [m.team?.department?.name, m.team?.team_leader?.full_name && `under ${m.team.team_leader.full_name}`]
        .filter(Boolean)
        .join(" · ") || null,
      department: m.team?.department?.name ?? null,
      joined: m.joined_at,
      left: m.left_at ?? (m.is_active ? null : m.updated_at),
    })),
    ...(users ?? []).map((u) => ({
      name: u.full_name,
      label: PERSON_ROLE_LABEL[u.role] ?? u.role,
      detail: u.department?.name ?? null,
      department: u.department?.name ?? null,
      joined: u.created_at,
      left: u.left_at ?? (u.is_active ? null : u.updated_at),
    })),
  ];
}

const activeAt = (p: MembershipPerson, cutoff: string) => p.joined < cutoff && (p.left === null || p.left >= cutoff);

export async function getMembershipGrowth(
  supabase: SB,
  scope?: { teamIds: string[]; departmentIds: string[] },
): Promise<GrowthPoint[]> {
  if (scope && scope.teamIds.length === 0 && scope.departmentIds.length === 0) {
    return buildEmptyGrowthSeries();
  }
  const people = await loadMembershipPeople(supabase, scope);

  let period = shiftPeriod(currentPeriod(), -5);
  const points: GrowthPoint[] = [];
  for (let i = 0; i < 6; i++) {
    const count = people.filter((p) => activeAt(p, shiftPeriod(period, 1))).length;
    points.push({ period, label: monthShortLabel(period), count });
    period = shiftPeriod(period, 1);
  }
  return points;
}

export type DepartmentCount = { name: string; start: number; end: number };

export type MonthMovement = {
  period: string;
  start: number;
  end: number;
  joined: MembershipPerson[];
  left: MembershipPerson[];
  byDepartment: DepartmentCount[];
};

// Month-by-month reconciliation behind the growth chart: who joined, who
// left, and the headcount at each month's start and end — newest first,
// from the first month anyone joined up to the current month.
export async function getMembershipMovements(supabase: SB): Promise<MonthMovement[]> {
  const people = await loadMembershipPeople(supabase);
  if (people.length === 0) return [];

  const departmentNames = [...new Set(people.map((p) => p.department ?? "No Department"))].sort();

  const earliest = people.map((p) => p.joined.slice(0, 7) + "-01").sort()[0];
  const months: MonthMovement[] = [];
  let period = earliest;
  const last = currentPeriod();
  while (period <= last) {
    const next = shiftPeriod(period, 1);
    const inMonth = (d: string | null) => d !== null && d >= period && d < next;
    const byDepartment = departmentNames
      .map((name) => ({
        name,
        start: people.filter((p) => (p.department ?? "No Department") === name && activeAt(p, period)).length,
        end: people.filter((p) => (p.department ?? "No Department") === name && activeAt(p, next)).length,
      }))
      .filter((d) => d.start > 0 || d.end > 0);
    months.push({
      period,
      start: people.filter((p) => activeAt(p, period)).length,
      end: people.filter((p) => activeAt(p, next)).length,
      joined: people.filter((p) => inMonth(p.joined)).sort((a, b) => a.joined.localeCompare(b.joined)),
      left: people.filter((p) => inMonth(p.left)).sort((a, b) => (a.left ?? "").localeCompare(b.left ?? "")),
      byDepartment,
    });
    period = next;
  }
  return months.reverse();
}

const NO_ID = "00000000-0000-0000-0000-000000000000";

function buildEmptyGrowthSeries(): GrowthPoint[] {
  let period = shiftPeriod(currentPeriod(), -5);
  const points: GrowthPoint[] = [];
  for (let i = 0; i < 6; i++) {
    points.push({ period, label: monthShortLabel(period), count: 0 });
    period = shiftPeriod(period, 1);
  }
  return points;
}

function monthShortLabel(period: string): string {
  return new Date(period + "T00:00:00").toLocaleDateString("en-US", { month: "short" });
}

export type ActionItem = {
  label: string;
  count: number;
  href: string;
  tone: "destructive" | "warning" | "success" | "secondary";
};

// Org-wide action items — Administrator/LCP/PM Manager/People-Management VP.
export async function getOrgActionItems(supabase: SB): Promise<ActionItem[]> {
  const monthStart = currentPeriod();

  const [{ data: pendingEntries }, { count: activeAudits }, { count: pendingReview }, { count: strikes }] =
    await Promise.all([
      supabase.from("reward_entries").select("batch_id").eq("status", "pending"),
      supabase.from("audit_cycles").select("id", { count: "exact", head: true }).eq("status", "active"),
      supabase
        .from("audit_submissions")
        .select("id", { count: "exact", head: true })
        .in("status", ["submitted", "resubmitted"]),
      supabase.from("strikes").select("id", { count: "exact", head: true }).gte("created_at", monthStart),
    ]);

  const pendingBatches = new Set((pendingEntries ?? []).map((e) => e.batch_id)).size;

  return [
    { label: "Pending Reward Approvals", count: pendingBatches, href: "/rewards/console/approvals", tone: "destructive" },
    { label: "Active Audit Cycles", count: activeAudits ?? 0, href: "/audits", tone: "warning" },
    { label: "Submissions Pending Review", count: pendingReview ?? 0, href: "/audits", tone: "destructive" },
    { label: "Strikes This Month", count: strikes ?? 0, href: "/strikes", tone: "secondary" },
  ];
}

// Department-scoped action items — a VP who isn't an org manager.
export async function getDepartmentActionItems(supabase: SB, departmentIds: string[]): Promise<ActionItem[]> {
  if (departmentIds.length === 0) {
    return [
      { label: "Pending Reward Approvals", count: 0, href: "/rewards/console/approvals", tone: "destructive" },
      { label: "Active Audit Cycles", count: 0, href: "/audits", tone: "warning" },
      { label: "Submissions Pending Review", count: 0, href: "/audits", tone: "destructive" },
      { label: "Strikes This Month", count: 0, href: "/strikes", tone: "secondary" },
    ];
  }

  const monthStart = currentPeriod();

  const [{ data: teams }, { data: sms }, { count: activeAudits }, { count: pendingReview }] = await Promise.all([
    supabase.from("teams").select("id").in("department_id", departmentIds),
    supabase.from("users").select("id").eq("role", "senior_manager").in("department_id", departmentIds),
    supabase.from("audit_cycles").select("id", { count: "exact", head: true }).eq("status", "active"),
    supabase
      .from("audit_submissions")
      .select("id", { count: "exact", head: true })
      .in("status", ["submitted", "resubmitted"])
      .in("department_id", departmentIds),
  ]);

  const teamIds = (teams ?? []).map((t) => t.id);
  const smIds = (sms ?? []).map((u) => u.id);
  const { data: members } =
    teamIds.length > 0
      ? await supabase.from("team_members").select("id").in("team_id", teamIds)
      : { data: [] as { id: string }[] };
  const memberIds = (members ?? []).map((m) => m.id);

  const [{ data: pendingEntries }, { count: strikes }] = await Promise.all([
    memberIds.length > 0 || smIds.length > 0
      ? supabase
          .from("reward_entries")
          .select("batch_id")
          .eq("status", "pending")
          .or(
            `team_member_id.in.(${memberIds.length > 0 ? memberIds.join(",") : "00000000-0000-0000-0000-000000000000"}),user_id.in.(${smIds.length > 0 ? smIds.join(",") : "00000000-0000-0000-0000-000000000000"})`,
          )
      : Promise.resolve({ data: [] as { batch_id: string }[] }),
    memberIds.length > 0 || smIds.length > 0
      ? supabase
          .from("strikes")
          .select("id", { count: "exact", head: true })
          .gte("created_at", monthStart)
          .or(
            `team_member_id.in.(${memberIds.length > 0 ? memberIds.join(",") : "00000000-0000-0000-0000-000000000000"}),user_id.in.(${smIds.length > 0 ? smIds.join(",") : "00000000-0000-0000-0000-000000000000"})`,
          )
      : Promise.resolve({ count: 0 }),
  ]);

  const pendingBatches = new Set((pendingEntries ?? []).map((e) => e.batch_id)).size;

  return [
    { label: "Pending Reward Approvals", count: pendingBatches, href: "/rewards/console/approvals", tone: "destructive" },
    { label: "Active Audit Cycles", count: activeAudits ?? 0, href: "/audits", tone: "warning" },
    { label: "Submissions Pending Review", count: pendingReview ?? 0, href: "/audits", tone: "destructive" },
    { label: "Strikes This Month", count: strikes ?? 0, href: "/strikes", tone: "secondary" },
  ];
}

// A Senior Manager's own action items — their own pending approvals, their
// team's audit submission status, PDP coverage, and strikes.
export async function getSmActionItems(
  supabase: SB,
  userId: string,
  teamId: string,
): Promise<ActionItem[]> {
  const monthStart = currentPeriod();

  const [{ data: myPending }, { data: activeCycles }, { data: members }, { count: strikes }] = await Promise.all([
    supabase.from("reward_entries").select("batch_id").eq("status", "pending").eq("awarded_by", userId),
    supabase.from("audit_cycles").select("id").eq("status", "active"),
    supabase.from("team_members").select("id").eq("team_id", teamId).eq("is_active", true),
    supabase
      .from("strikes")
      .select("id", { count: "exact", head: true })
      .gte("created_at", monthStart)
      .eq("issued_by", userId),
  ]);

  const memberIds = (members ?? []).map((m) => m.id);
  const activeCycleIds = (activeCycles ?? []).map((c) => c.id);

  const { data: mySubmissions } =
    activeCycleIds.length > 0
      ? await supabase
          .from("audit_submissions")
          .select("audit_cycle_id, status")
          .eq("team_leader_id", userId)
          .in("audit_cycle_id", activeCycleIds)
      : { data: [] as { audit_cycle_id: string; status: string }[] };

  const submittedCycleIds = new Set(
    (mySubmissions ?? []).filter((s) => s.status !== "not_submitted").map((s) => s.audit_cycle_id),
  );
  const notYetSubmitted = activeCycleIds.filter((id) => !submittedCycleIds.has(id)).length;

  const { data: pdps } =
    memberIds.length > 0
      ? await supabase.from("team_pdps").select("team_member_id").in("team_member_id", memberIds).eq("is_active", true)
      : { data: [] as { team_member_id: string }[] };
  const membersWithPdp = new Set((pdps ?? []).map((p) => p.team_member_id)).size;
  const membersWithoutPdp = memberIds.length - membersWithPdp;

  const pendingBatches = new Set((myPending ?? []).map((e) => e.batch_id)).size;

  return [
    { label: "Awaiting Approval", count: pendingBatches, href: "/rewards/console", tone: "destructive" },
    { label: "Audits Not Yet Submitted", count: notYetSubmitted, href: "/audits", tone: "warning" },
    { label: "Members Without a PDP", count: Math.max(0, membersWithoutPdp), href: "/team-pdp", tone: "warning" },
    { label: "Strikes This Month", count: strikes ?? 0, href: "/strikes", tone: "secondary" },
  ];
}
