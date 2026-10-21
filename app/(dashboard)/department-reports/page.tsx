import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { ReportDocView } from "@/components/shared/report-doc-view";
import { buildReportPeriod, shiftReportPeriod, currentPeriodKey } from "@/lib/report-period";
import { getDepartmentReport } from "@/lib/department-report";
import { buildDepartmentReportDoc } from "@/lib/department-report-doc";
import { ReportFilters } from "./report-filters";

export default async function DepartmentReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ department?: string; period?: string; key?: string }>;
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

  const data = departmentId ? await getDepartmentReport(supabase, departmentId, period) : null;
  const doc = data ? buildDepartmentReportDoc(data, period, new Date()) : null;

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Department Reports</h1>
        <p className="text-muted-foreground">
          Everything happening in a department for a week, month or quarter: HR size, tasks, targets, performance
          parameters, engagements and rewards.
        </p>
      </div>

      <ReportFilters
        departments={list}
        departmentId={departmentId ?? null}
        kind={period.kind}
        periodKey={period.key}
        label={period.label}
        prevKey={shiftReportPeriod(period, -1)}
        nextKey={shiftReportPeriod(period, 1)}
        currentKeys={{ week: currentPeriodKey("week"), month: currentPeriodKey("month"), quarter: currentPeriodKey("quarter") }}
      />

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
