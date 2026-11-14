import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { ReportDocView } from "@/components/shared/report-doc-view";
import { buildReportPeriod, shiftReportPeriod, currentPeriodKey } from "@/lib/report-period";
import { getDepartmentReport } from "@/lib/department-report";
import { buildDepartmentReportDoc } from "@/lib/department-report-doc";
import { getTeamReport, listDepartmentTeams } from "@/lib/team-report";
import { buildTeamReportDoc } from "@/lib/team-report-doc";
import { isSmTeamReportEnabled } from "@/lib/report-access";
import { ReportFilters } from "./report-filters";
import { SmTeamReportToggle } from "./sm-team-report-toggle";

export default async function DepartmentReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ department?: string; team?: string; period?: string; key?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isOrgManager(user)) redirect("/dashboard");

  const params = await searchParams;
  const supabase = await createClient();
  const { data: departments } = await supabase.from("departments").select("id, name").eq("is_active", true).order("name");
  const list = departments ?? [];
  const departmentId = list.some((d) => d.id === params.department) ? params.department! : list[0]?.id;
  const period = buildReportPeriod(params.period, params.key);

  // A team narrows the report to that team; it has to be one of the
  // chosen department's.
  const [teams, smTeamReportEnabled] = await Promise.all([
    departmentId ? listDepartmentTeams(supabase, departmentId) : [],
    isSmTeamReportEnabled(supabase),
  ]);
  const teamId = teams.some((t) => t.id === params.team) ? params.team! : null;

  const now = new Date();
  let doc = null;
  if (teamId) {
    const data = await getTeamReport(supabase, teamId, period);
    doc = data ? buildTeamReportDoc(data, period, now) : null;
  } else if (departmentId) {
    const data = await getDepartmentReport(supabase, departmentId, period);
    doc = data ? buildDepartmentReportDoc(data, period, now) : null;
  }

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Department Reports</h1>
        <p className="text-muted-foreground">
          Everything happening in a department, or in one of its teams, for a week, month or quarter: HR size, tasks,
          targets, performance parameters, engagements and rewards.
        </p>
      </div>

      <ReportFilters
        departments={list}
        departmentId={departmentId ?? null}
        teams={teams}
        teamId={teamId}
        kind={period.kind}
        periodKey={period.key}
        label={period.label}
        prevKey={shiftReportPeriod(period, -1)}
        nextKey={shiftReportPeriod(period, 1)}
        currentKeys={{ week: currentPeriodKey("week"), month: currentPeriodKey("month"), quarter: currentPeriodKey("quarter") }}
      />

      <SmTeamReportToggle enabled={smTeamReportEnabled} />

      {doc ? (
        <ReportDocView doc={doc} />
      ) : (
        <Card>
          <CardContent className="text-muted-foreground p-6 text-sm">No departments to report on.</CardContent>
        </Card>
      )}
    </div>
  );
}
