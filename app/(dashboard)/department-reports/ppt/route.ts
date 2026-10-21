import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { buildReportPeriod } from "@/lib/report-period";
import { getDepartmentReport } from "@/lib/department-report";
import { buildDepartmentReportDoc } from "@/lib/department-report-doc";
import { buildDepartmentDeck } from "@/lib/department-report-deck";
import { renderDeckPptx, pptxResponse } from "@/lib/report-ppt/pptx";

// The Department Report as a PowerPoint in the Roohafza GB template.
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Not signed in", { status: 401 });
  if (!isOrgManager(user)) return new Response("Forbidden", { status: 403 });

  const url = new URL(request.url);
  const departmentId = url.searchParams.get("department");
  if (!departmentId) return new Response("Choose a department", { status: 400 });
  const period = buildReportPeriod(url.searchParams.get("period") ?? undefined, url.searchParams.get("key") ?? undefined);

  const supabase = await createClient();
  const data = await getDepartmentReport(supabase, departmentId, period);
  if (!data) return new Response("Department not found", { status: 404 });

  const doc = buildDepartmentReportDoc(data, period, new Date());
  const deck = buildDepartmentDeck(data, period, doc);
  return pptxResponse(await renderDeckPptx(deck), `${deck.fileTitle}.pptx`);
}
