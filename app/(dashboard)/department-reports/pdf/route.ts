import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { buildReportPeriod } from "@/lib/report-period";
import { getDepartmentReport } from "@/lib/department-report";
import { buildDepartmentReportDoc } from "@/lib/department-report-doc";
import { getTeamReport } from "@/lib/team-report";
import { buildTeamReportDoc } from "@/lib/team-report-doc";
import { renderReportPdf, pdfResponse } from "@/lib/report-doc/pdf";

// The Department Report (or, with ?team=, one team's report) as a PDF
// document — same blocks as the page, drawn as a document with its charts
// (not a print of the website).
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Not signed in", { status: 401 });
  if (!isOrgManager(user)) return new Response("Forbidden", { status: 403 });

  const url = new URL(request.url);
  const departmentId = url.searchParams.get("department");
  const teamId = url.searchParams.get("team");
  if (!departmentId && !teamId) return new Response("Choose a department", { status: 400 });
  const period = buildReportPeriod(url.searchParams.get("period") ?? undefined, url.searchParams.get("key") ?? undefined);

  const supabase = await createClient();
  if (teamId) {
    const data = await getTeamReport(supabase, teamId, period);
    if (!data) return new Response("Team not found", { status: 404 });
    const bytes = await renderReportPdf(buildTeamReportDoc(data, period, new Date()));
    return pdfResponse(bytes, `${data.team.label} - ${period.label}.pdf`);
  }

  const data = await getDepartmentReport(supabase, departmentId!, period);
  if (!data) return new Response("Department not found", { status: 404 });

  const doc = buildDepartmentReportDoc(data, period, new Date());
  const bytes = await renderReportPdf(doc);
  return pdfResponse(bytes, `${data.department.name} - ${period.label}.pdf`);
}
