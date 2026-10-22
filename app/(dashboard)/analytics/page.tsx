import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { parsePeriod, formatPeriod, shiftPeriod } from "@/lib/period";
import { PeriodNav } from "@/components/shared/period-nav";
import { MEMBERSHIP_STATUS_LABELS } from "@/lib/validation/membership-status";
import { MEETING_ATTENDANCE_LABELS } from "@/lib/validation/engagement";
import { LEADERSHIP_STAGES } from "@/lib/validation/leadership-tracking";
import { computeTeamMetrics } from "@/lib/team-metrics";
import { DepartmentFilter } from "./department-filter";
import { StatusPieChart } from "@/components/shared/status-pie-chart";
import type { Tables } from "@/lib/types/database.types";
import { loadSelectionRows } from "@/lib/applications/selection";
import {
  APPLICATION_OUTCOME_COLORS,
  APPLICATION_OUTCOME_LABELS,
  onlyMarkedForms,
  selectionStats,
  type SelectionStats,
} from "@/lib/applications/outcome";

const STATUS_COLORS = {
  success: "var(--success)",
  warning: "var(--warning)",
  destructive: "var(--destructive)",
  primary: "var(--primary)",
  chart2: "var(--chart-2)",
  muted: "var(--muted-foreground)",
};

const IXP_INTEREST_LABELS: Record<string, string> = { yes: "Yes", maybe: "Maybe", no: "No" };

function BarRow({ label, count, total }: { label: string; count: number; total: number }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span>{label}</span>
        <span className="text-muted-foreground">
          {count} ({pct}%)
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function RateCard({ title, numerator, denominator }: { title: string; numerator: number; denominator: number }) {
  const pct = denominator > 0 ? Math.round((numerator / denominator) * 100) : null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-3xl font-semibold tracking-tight">{pct !== null ? `${pct}%` : "—"}</p>
        <p className="text-xs text-muted-foreground">
          {numerator} of {denominator}
        </p>
      </CardContent>
    </Card>
  );
}

function SelectionStat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div>
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="text-2xl font-semibold tabular-nums" style={color ? { color } : undefined}>
        {value}
      </p>
    </div>
  );
}

function SelectionTable({
  firstColumn,
  rows,
}: {
  firstColumn: string;
  rows: { key: string; label: string; stats: SelectionStats }[];
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{firstColumn}</TableHead>
          <TableHead className="text-right">Applicants</TableHead>
          <TableHead className="text-right">Selected</TableHead>
          <TableHead className="text-right">Pending</TableHead>
          <TableHead className="w-40">Selection ratio</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.key}>
            <TableCell className="max-w-56 truncate font-medium" title={r.label}>
              {r.label}
            </TableCell>
            <TableCell className="text-right tabular-nums">{r.stats.applicants}</TableCell>
            <TableCell className="text-right tabular-nums">{r.stats.selected}</TableCell>
            <TableCell className="text-right tabular-nums">{r.stats.pending}</TableCell>
            <TableCell>
              <div className="flex items-center gap-2">
                <div className="bg-muted h-2 flex-1 overflow-hidden rounded-full">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${r.stats.selectionRatio ?? 0}%`, background: APPLICATION_OUTCOME_COLORS.selected }}
                  />
                </div>
                <span className="w-10 text-right text-xs tabular-nums">{pct(r.stats.selectionRatio)}</span>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function pct(value: number | null) {
  return value !== null ? `${value}%` : "—";
}

function avgOf(values: (number | null)[]): number | null {
  const nums = values.filter((v): v is number => v !== null);
  return nums.length > 0 ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length) : null;
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ department?: string; period?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "senior_manager") redirect("/dashboard");

  const { department: selectedDepartmentId, period: periodParam } = await searchParams;
  const period = parsePeriod(periodParam);
  const supabase = await createClient();

  const { data: departments } = await supabase.from("departments").select("id, name").order("name");

  const teamsQuery = supabase
    .from("teams")
    .select(
      "id, department_id, team_leader:users!teams_team_leader_id_fkey(id, full_name), department:departments!teams_department_id_fkey(name)",
    );
  const { data: teams } = selectedDepartmentId
    ? await teamsQuery.eq("department_id", selectedDepartmentId)
    : await teamsQuery;

  const teamIds = (teams ?? []).map((t) => t.id);
  const { data: members } =
    teamIds.length > 0
      ? await supabase.from("team_members").select("*").in("team_id", teamIds).eq("is_active", true)
      : { data: [] as Tables<"team_members">[] };
  const memberIds = (members ?? []).map((m) => m.id);
  const membersByTeam = new Map<string, Tables<"team_members">[]>();
  for (const m of members ?? []) {
    const list = membersByTeam.get(m.team_id) ?? [];
    list.push(m);
    membersByTeam.set(m.team_id, list);
  }

  // Audit results follow both filters: only this month's audit cycle(s),
  // and — when a department is picked — only that department's submissions.
  const { data: auditCycles } = await supabase.from("audit_cycles").select("id").eq("period", period);
  const auditCycleIds = (auditCycles ?? []).map((c) => c.id);
  const auditSubmissionsQuery =
    auditCycleIds.length > 0
      ? supabase.from("audit_submissions").select("id").in("audit_cycle_id", auditCycleIds)
      : null;
  const { data: auditSubmissionIds } = auditSubmissionsQuery
    ? await (selectedDepartmentId ? auditSubmissionsQuery.eq("department_id", selectedDepartmentId) : auditSubmissionsQuery)
    : { data: [] as { id: string }[] };
  const auditIds = (auditSubmissionIds ?? []).map((s) => s.id);

  const [
    { data: membershipStatuses },
    { data: ixpEntries },
    { data: leadershipEntries },
    { data: lecImplementations },
    { data: attendance },
    { data: auditResults },
    teamMetricsList,
  ] = await Promise.all([
    memberIds.length > 0
      ? supabase.from("membership_status").select("status").in("team_member_id", memberIds).eq("period", period)
      : Promise.resolve({ data: [] as { status: string }[] }),
    memberIds.length > 0
      ? supabase.from("ixp_tracking").select("interest").in("team_member_id", memberIds)
      : Promise.resolve({ data: [] as { interest: string }[] }),
    memberIds.length > 0
      ? supabase.from("leadership_tracking").select("stage").in("team_member_id", memberIds).eq("period", period)
      : Promise.resolve({ data: [] as { stage: number }[] }),
    teamIds.length > 0
      ? supabase.from("lec_implementation").select("is_completed").in("team_id", teamIds)
      : Promise.resolve({ data: [] as { is_completed: boolean }[] }),
    memberIds.length > 0
      ? supabase
          .from("engagement_attendance")
          .select("status, engagement_meetings!inner(meeting_date)")
          .in("team_member_id", memberIds)
          .gte("engagement_meetings.meeting_date", period)
          .lt("engagement_meetings.meeting_date", shiftPeriod(period, 1))
      : Promise.resolve({ data: [] as { status: string }[] }),
    auditIds.length > 0
      ? supabase.from("audit_results").select("initial_result, final_result").in("audit_submission_id", auditIds)
      : Promise.resolve({ data: [] as { initial_result: string | null; final_result: string | null }[] }),
    Promise.all(
      (teams ?? []).map(async (team) => ({
        team,
        metrics: await computeTeamMetrics(supabase, team.id, membersByTeam.get(team.id) ?? [], period),
      })),
    ),
  ]);

  const statusCounts = new Map<string, number>();
  for (const s of membershipStatuses ?? []) {
    statusCounts.set(s.status, (statusCounts.get(s.status) ?? 0) + 1);
  }
  const totalMembers = membershipStatuses?.length ?? 0;

  const interestCounts = new Map<string, number>();
  for (const i of ixpEntries ?? []) {
    interestCounts.set(i.interest, (interestCounts.get(i.interest) ?? 0) + 1);
  }
  const totalIxp = ixpEntries?.length ?? 0;

  const stageCounts = new Map<number, number>();
  for (const l of leadershipEntries ?? []) {
    stageCounts.set(l.stage, (stageCounts.get(l.stage) ?? 0) + 1);
  }
  const totalLeadership = leadershipEntries?.length ?? 0;
  const avgStage =
    totalLeadership > 0
      ? ((leadershipEntries ?? []).reduce((sum, l) => sum + l.stage, 0) / totalLeadership).toFixed(1)
      : null;

  const lecCompleted =(lecImplementations ?? []).filter((l) => l.is_completed).length;
  const lecTotal = lecImplementations?.length ?? 0;

  const present = (attendance ?? []).filter((a) => a.status === "present" || a.status === "late").length;
  const totalAttendance = attendance?.length ?? 0;

  let auditPass = 0;
  let auditDecided = 0;
  for (const r of auditResults ?? []) {
    const result = r.final_result ?? r.initial_result;
    if (!result) continue;
    auditDecided += 1;
    if (result === "pass") auditPass += 1;
  }

  // ---- Internal Roles selection (all time; RLS limits it to the forms the
  // viewer can see responses of). Each applicant counts towards their own
  // department: a JM's team's department, an SM's department.
  const selectionRows = await loadSelectionRows(supabase);
  const applicantTeamMemberIds = [...new Set(selectionRows.map((r) => r.teamMemberId).filter((id): id is string => !!id))];
  const applicantUserIds = [...new Set(selectionRows.map((r) => r.userId).filter((id): id is string => !!id))];
  const chunks = <T,>(items: T[]) => Array.from({ length: Math.ceil(items.length / 150) }, (_, i) => items.slice(i * 150, i * 150 + 150));
  const [applicantMembers, applicantUsers, { data: selectionApps }] = await Promise.all([
    Promise.all(
      chunks(applicantTeamMemberIds).map((ids) =>
        supabase.from("team_members").select("id, team:teams!inner(department_id)").in("id", ids),
      ),
    ).then((rs) => rs.flatMap((r) => (r.data ?? []) as unknown as { id: string; team: { department_id: string } | null }[])),
    Promise.all(chunks(applicantUserIds).map((ids) => supabase.from("users").select("id, department_id").in("id", ids))).then((rs) =>
      rs.flatMap((r) => r.data ?? []),
    ),
    selectionRows.length > 0
      ? supabase.from("applications").select("id, title, start_at").in("id", [...new Set(selectionRows.map((r) => r.applicationId))])
      : Promise.resolve({ data: [] as { id: string; title: string; start_at: string }[] }),
  ]);
  const deptOfMember = new Map(applicantMembers.map((m) => [m.id, m.team?.department_id ?? null]));
  const deptOfUser = new Map(applicantUsers.map((u) => [u.id, u.department_id]));
  const applicantDept = (r: (typeof selectionRows)[number]) =>
    (r.teamMemberId ? deptOfMember.get(r.teamMemberId) : r.userId ? deptOfUser.get(r.userId) : null) ?? null;
  const scopedSelectionRows = selectedDepartmentId
    ? selectionRows.filter((r) => applicantDept(r) === selectedDepartmentId)
    : selectionRows;
  // Overall and per-department ratios only count forms whose outcomes are
  // being marked; the per-form table lists every form.
  const markedSelectionRows = onlyMarkedForms(scopedSelectionRows);
  const overallSelection = selectionStats(markedSelectionRows);
  const selectionByForm = (selectionApps ?? [])
    .map((a) => ({ id: a.id, title: a.title, startAt: a.start_at, stats: selectionStats(scopedSelectionRows.filter((r) => r.applicationId === a.id)) }))
    .filter((a) => a.stats.applicants > 0)
    .sort((a, b) => b.startAt.localeCompare(a.startAt));
  const departmentName = new Map((departments ?? []).map((d) => [d.id, d.name]));
  const selectionByDepartment = [...new Set(markedSelectionRows.map(applicantDept))]
    .map((deptId) => ({
      id: deptId ?? "none",
      name: deptId ? (departmentName.get(deptId) ?? "—") : "No department",
      stats: selectionStats(
        markedSelectionRows.filter((r) => applicantDept(r) === deptId),
        { requireMarked: false },
      ),
    }))
    .sort((a, b) => (b.stats.selectionRatio ?? -1) - (a.stats.selectionRatio ?? -1) || a.name.localeCompare(b.name));

  const departmentGroups = new Map<
    string,
    { name: string; performance: (number | null)[]; efficiency: (number | null)[]; engagement: (number | null)[] }
  >();
  for (const { team, metrics } of teamMetricsList) {
    const deptId = team.department_id;
    const group = departmentGroups.get(deptId) ?? {
      name: team.department?.name ?? "—",
      performance: [],
      efficiency: [],
      engagement: [],
    };
    group.performance.push(metrics.teamPerformancePct);
    group.efficiency.push(metrics.teamEfficiencyPct);
    group.engagement.push(metrics.teamEngagementPct);
    departmentGroups.set(deptId, group);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
          <p className="text-muted-foreground">Org-wide snapshot for {formatPeriod(period)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <PeriodNav basePath="/analytics" period={period} params={{ department: selectedDepartmentId }} />
          <DepartmentFilter departments={departments ?? []} current={selectedDepartmentId ?? "all"} periodParam={periodParam} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <RateCard title="LEC Implementation (current)" numerator={lecCompleted} denominator={lecTotal} />
        <RateCard title="Engagement Attendance" numerator={present} denominator={totalAttendance} />
        <RateCard title="Audit Pass Rate" numerator={auditPass} denominator={auditDecided} />
        <RateCard
          title="iXP Interested (Yes, current)"
          numerator={interestCounts.get("yes") ?? 0}
          denominator={totalIxp}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Team Target vs Achieved, Efficiency, Engagement</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {teamMetricsList.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No teams found.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Team Leader</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Target vs Achieved</TableHead>
                  <TableHead>Efficiency</TableHead>
                  <TableHead>Engagement</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {teamMetricsList.map(({ team, metrics }) => (
                  <TableRow key={team.id}>
                    <TableCell className="font-medium">{team.team_leader?.full_name}</TableCell>
                    <TableCell>{team.department?.name}</TableCell>
                    <TableCell>{pct(metrics.teamPerformancePct)}</TableCell>
                    <TableCell>{pct(metrics.teamEfficiencyPct)}</TableCell>
                    <TableCell>{pct(metrics.teamEngagementPct)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Department Averages (across Senior Managers)</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {departmentGroups.size === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No teams found.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Department</TableHead>
                  <TableHead>Avg Target vs Achieved</TableHead>
                  <TableHead>Avg Efficiency</TableHead>
                  <TableHead>Avg Engagement</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...departmentGroups.entries()].map(([deptId, group]) => (
                  <TableRow key={deptId}>
                    <TableCell className="font-medium">{group.name}</TableCell>
                    <TableCell>{pct(avgOf(group.performance))}</TableCell>
                    <TableCell>{pct(avgOf(group.efficiency))}</TableCell>
                    <TableCell>{pct(avgOf(group.engagement))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {selectionByForm.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Internal Roles — Selection Ratio (all time)</CardTitle>
            <p className="text-muted-foreground text-xs">
              Selected ÷ applicants, from the outcomes marked on each form&apos;s responses. Someone who applied more than once counts
              once; forms with no outcomes marked yet are left out of the overall and department ratios.
            </p>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              <SelectionStat label="Selection ratio" value={pct(overallSelection.selectionRatio)} color={APPLICATION_OUTCOME_COLORS.selected} />
              <SelectionStat label="Applicants" value={String(overallSelection.applicants)} />
              <SelectionStat label={APPLICATION_OUTCOME_LABELS.selected} value={String(overallSelection.selected)} />
              <SelectionStat label={APPLICATION_OUTCOME_LABELS.waitlisted} value={String(overallSelection.waitlisted)} />
              <SelectionStat label={APPLICATION_OUTCOME_LABELS.not_selected} value={String(overallSelection.notSelected)} />
              <SelectionStat label={APPLICATION_OUTCOME_LABELS.pending} value={String(overallSelection.pending)} />
            </div>
            <div className="space-y-6">
              <SelectionTable firstColumn="Form" rows={selectionByForm.map((f) => ({ key: f.id, label: f.title, stats: f.stats }))} />
              <SelectionTable firstColumn="Department" rows={selectionByDepartment.map((d) => ({ key: d.id, label: d.name, stats: d.stats }))} />
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Membership Status Distribution — {formatPeriod(period)}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {totalMembers === 0 ? (
              <p className="text-sm text-muted-foreground">No membership status recorded this month.</p>
            ) : (
              <>
                <StatusPieChart
                  data={Object.entries(MEMBERSHIP_STATUS_LABELS).map(([key, label]) => ({
                    name: label,
                    value: statusCounts.get(key) ?? 0,
                    color: MEMBERSHIP_STATUS_COLORS[key as keyof typeof MEMBERSHIP_STATUS_COLORS],
                  }))}
                />
                {Object.entries(MEMBERSHIP_STATUS_LABELS).map(([key, label]) => (
                  <BarRow key={key} label={label} count={statusCounts.get(key) ?? 0} total={totalMembers} />
                ))}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Leadership Stage Distribution — {formatPeriod(period)}</CardTitle>
            {avgStage && (
              <p className="text-muted-foreground text-xs">
                Average stage {avgStage} across {totalLeadership} Junior Manager{totalLeadership === 1 ? "" : "s"}
              </p>
            )}
          </CardHeader>
          <CardContent className="space-y-3">
            {totalLeadership === 0 ? (
              <p className="text-sm text-muted-foreground">No leadership stage recorded for {formatPeriod(period)}.</p>
            ) : (
              <>
                <StatusPieChart
                  data={LEADERSHIP_STAGES.map((stage) => ({
                    name: `Stage ${stage}`,
                    value: stageCounts.get(stage) ?? 0,
                    color: LEADERSHIP_STAGE_COLORS[stage],
                  }))}
                />
                {LEADERSHIP_STAGES.map((stage) => (
                  <BarRow key={stage} label={`Stage ${stage}`} count={stageCounts.get(stage) ?? 0} total={totalLeadership} />
                ))}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>iXP Interest (current)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {totalIxp === 0 ? (
              <p className="text-sm text-muted-foreground">No iXP tracking recorded yet.</p>
            ) : (
              <>
                <StatusPieChart
                  data={Object.entries(IXP_INTEREST_LABELS).map(([key, label]) => ({
                    name: label,
                    value: interestCounts.get(key) ?? 0,
                    color: IXP_INTEREST_COLORS[key as keyof typeof IXP_INTEREST_COLORS],
                  }))}
                />
                {Object.entries(IXP_INTEREST_LABELS).map(([key, label]) => (
                  <BarRow key={key} label={label} count={interestCounts.get(key) ?? 0} total={totalIxp} />
                ))}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Audit Results — {formatPeriod(period)}</CardTitle>
          </CardHeader>
          <CardContent>
            {auditDecided === 0 ? (
              <p className="text-sm text-muted-foreground">No audit results decided for {formatPeriod(period)}.</p>
            ) : (
              <StatusPieChart
                data={[
                  { name: "Pass", value: auditPass, color: STATUS_COLORS.success },
                  { name: "Fail", value: auditDecided - auditPass, color: STATUS_COLORS.destructive },
                ]}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Engagement Attendance Distribution — {formatPeriod(period)}</CardTitle>
          </CardHeader>
          <CardContent>
            {totalAttendance === 0 ? (
              <p className="text-sm text-muted-foreground">No attendance recorded for {formatPeriod(period)}.</p>
            ) : (
              <StatusPieChart
                data={Object.entries(MEETING_ATTENDANCE_LABELS).map(([key, label]) => ({
                  name: label,
                  value: (attendance ?? []).filter((a) => a.status === key).length,
                  color: ATTENDANCE_STATUS_COLORS[key as keyof typeof ATTENDANCE_STATUS_COLORS],
                }))}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

const MEMBERSHIP_STATUS_COLORS = {
  hehp: "var(--success)",
  help: "var(--warning)",
  lehp: "var(--warning)",
  lelp: "var(--destructive)",
  na: "var(--muted-foreground)",
};

const LEADERSHIP_STAGE_COLORS: Record<number, string> = {
  1: "var(--destructive)",
  2: "var(--warning)",
  3: "var(--info)",
  4: "var(--chart-2)",
  5: "var(--success)",
};

const IXP_INTEREST_COLORS = {
  yes: "var(--success)",
  maybe: "var(--warning)",
  no: "var(--destructive)",
};

const ATTENDANCE_STATUS_COLORS = {
  present: "var(--success)",
  late: "var(--info)",
  excused_absence: "var(--warning)",
  unexcused_absence: "var(--destructive)",
};
