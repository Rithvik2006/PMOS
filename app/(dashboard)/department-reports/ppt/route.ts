import { getCurrentUser } from "@/lib/auth/session";
import { reportDownloadAccess } from "@/lib/report-access";
import { buildReportPeriod } from "@/lib/report-period";
import { getDepartmentReport } from "@/lib/department-report";
import { buildDepartmentReportDoc } from "@/lib/department-report-doc";
import { buildDepartmentDeck } from "@/lib/department-report-deck";
import { getTeamReport } from "@/lib/team-report";
import { buildTeamReportDoc } from "@/lib/team-report-doc";
import { buildTeamDeck } from "@/lib/team-report-deck";
import { renderDeckPptx, pptxResponse } from "@/lib/report-ppt/pptx";

// The Department Report (or, with ?team=, one team's report) as a
// PowerPoint in the Roohafza GB template.
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Not signed in", { status: 401 });

  const url = new URL(request.url);
  const departmentId = url.searchParams.get("department");
  const teamId = url.searchParams.get("team");
  // Org managers get any report; a Senior Manager only their own team's,
  // and only while that's switched on.
  const access = await reportDownloadAccess(user, teamId);
  if (!access.ok) return new Response(access.message, { status: access.status });
  if (!departmentId && !teamId) return new Response("Choose a department", { status: 400 });
  const period = buildReportPeriod(url.searchParams.get("period") ?? undefined, url.searchParams.get("key") ?? undefined);

  const supabase = access.supabase;
  if (teamId) {
    const data = await getTeamReport(supabase, teamId, period);
    if (!data) return new Response("Team not found", { status: 404 });
    const deck = buildTeamDeck(data, period, buildTeamReportDoc(data, period, new Date()));
    return pptxResponse(await renderDeckPptx(deck), `${deck.fileTitle}.pptx`);
  }

  const data = await getDepartmentReport(supabase, departmentId!, period);
  if (!data) return new Response("Department not found", { status: 404 });

  const doc = buildDepartmentReportDoc(data, period, new Date());
  const deck = buildDepartmentDeck(data, period, doc);
  return pptxResponse(await renderDeckPptx(deck), `${deck.fileTitle}.pptx`);
}
