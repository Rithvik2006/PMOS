import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { buildPipelineWorkbook } from "@/lib/mb-pipeline/export";
import { loadPipeline } from "@/lib/mb-pipeline/store";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user?.is_active || !isOrgManager(user)) return new Response("Pipeline access required.", { status: 403 });

  const upload = new URL(request.url).searchParams.get("upload");
  if (!upload) return new Response("Choose a saved pipeline upload.", { status: 400 });

  const { data } = await loadPipeline();
  const pipeline = data.imports.find((item) => item.id === upload);
  if (!pipeline) return new Response("Upload not found.", { status: 404 });

  const bytes = await buildPipelineWorkbook(pipeline);
  const filename = encodeURIComponent(`${pipeline.title} - MB Pipeline.xlsx`).replace(/['()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="MB Pipeline.xlsx"; filename*=UTF-8''${filename}`,
      "Cache-Control": "private, no-store",
    },
  });
}
