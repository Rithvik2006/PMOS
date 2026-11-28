import { getCurrentUser } from "@/lib/auth/session";
import { mesAccess } from "@/lib/mes/access";
import { loadMesImport, mesDirectory } from "@/lib/mes/server";
import { mesReport } from "@/lib/mes/report";
import { docToSlides } from "@/lib/report-ppt/deck";
import { renderDeckPptx, pptxResponse } from "@/lib/report-ppt/pptx";
import { renderReportPdf, pdfResponse } from "@/lib/report-doc/pdf";
import { renderMesTemplatePptx } from "@/lib/mes/template-pptx";

export const maxDuration = 120;

export async function GET(request: Request) {
  const access = mesAccess(await getCurrentUser());
  if (!access.view) return new Response("Report access required.", { status: 403 });
  const query = new URL(request.url).searchParams;
  const named = query.get("names") === "1";
  if (named && !access.namedReport) return new Response("Named report access required.", { status: 403 });
  const data = await loadMesImport(query.get("id") ?? "");
  if (!data || (named && !data.named)) return new Response("Report not found.", { status: 404 });
  const directory = await mesDirectory(false);
  const scope = query.get("scope") ?? "all";
  if (scope !== "all" && !directory.departments.some((d) => scope === `department:${d.id}`)
      && !directory.teams.some((t) => scope === `team:${t.id}`)) {
    return new Response("Report scope not found.", { status: 404 });
  }
  const powerpoint = query.get("format") === "ppt";
  if (query.get("format") === "template-ppt") {
    const presenter = query.get("presenter")?.trim();
    if (!presenter || presenter.length > 100 || /[\u0000-\u001f\u007f]/.test(presenter)) {
      return new Response("Enter a presenter name of up to 100 characters.", { status: 400 });
    }
    const response = pptxResponse(await renderMesTemplatePptx(data, directory, scope, presenter), "MES Report - AIESEC Template.pptx");
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  const doc = mesReport(data.rows, directory, scope, named, !powerpoint, data.questionOrder);
  if (data.title) doc.title = data.title;
  const title = named ? "MES Report - Confidential" : "MES Report";
  const response = powerpoint
    ? pptxResponse(await renderDeckPptx({ fileTitle: title, cover: { title: "MES Report", subtitle: data.title ? `${data.title} · ${doc.subtitle}` : doc.subtitle, detail: doc.meta }, slides: docToSlides(doc) }), `${title}.pptx`)
    : pdfResponse(await renderReportPdf(doc), `${title}.pdf`);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
