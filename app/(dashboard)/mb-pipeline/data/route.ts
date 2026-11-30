import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { categories, formFields, responseKey, subtypesFor, type PipelineMember } from "@/lib/mb-pipeline/model";
import { loadPipeline, savePipeline } from "@/lib/mb-pipeline/store";

const short = z.string().trim().max(200);
const notes = z.string().trim().max(6000);
const answerKeys = Object.keys(formFields);
const answers = z.record(z.string().refine((key) => answerKeys.includes(key)), notes);
const response = z.object({
  name: short.min(1), portfolio: short, answers,
  preferences: z.array(z.object({ portfolio: short.min(1), rank: z.union([z.literal(1), z.literal(2)]) })).max(30),
});
const review = z.object({
  category: z.union([z.literal(""), z.enum(categories)]),
  subtype: short, role: short, tenure: short, notes, targetRole: short, wayforward: notes, owner: short,
}).refine(({ category, subtype }) => !subtype || (category && subtypesFor(category).includes(subtype)));
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("import"), rows: z.array(response).min(1).max(1000) }),
  z.object({ action: z.literal("review"), id: z.uuid(), reviewedAt: z.string(), review }),
]);

export async function POST(request: Request) {
  const actor = await getCurrentUser();
  if (!actor?.is_active || !isOrgManager(actor)) return new Response("Pipeline access required.", { status: 403 });
  if (request.headers.get("origin") !== new URL(request.url).origin ||
      !request.headers.get("content-type")?.startsWith("application/json")) return new Response("Invalid request.", { status: 400 });

  try {
    const body = await request.text();
    if (body.length > 4_000_000) return new Response("The response workbook is too large.", { status: 413 });
    const parsed = input.safeParse(JSON.parse(body));
    if (!parsed.success) return new Response("Check the response workbook or review fields and try again.", { status: 400 });
    const { data, etag } = await loadPipeline();
    const change = parsed.data;
    const now = new Date().toISOString();
    let members = data.members;
    if (change.action === "import") {
      const byPerson = new Map(members.map((member) => [responseKey(member), member]));
      for (const row of change.rows) {
        const key = responseKey(row);
        const previous = byPerson.get(key);
        const updated: PipelineMember = { ...previous, ...row, id: previous?.id ?? crypto.randomUUID() };
        byPerson.set(key, updated);
      }
      members = [...byPerson.values()];
    } else {
      const member = members.find((item) => item.id === change.id);
      if (!member) return new Response("Member not found.", { status: 404 });
      if ((member.reviewedAt ?? "") !== change.reviewedAt) {
        return new Response("This review changed. Refresh the page before saving again.", { status: 409 });
      }
      members = members.map((item) => item.id === change.id ? { ...item, review: change.review, reviewedAt: now } : item);
    }
    await savePipeline({ updatedAt: now, members }, etag);
    return Response.json({ members: members.length }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof SyntaxError) return new Response("Invalid request.", { status: 400 });
    if (error instanceof Error && ["PreconditionFailed", "ConditionalRequestConflict"].includes(error.name)) {
      return new Response("The pipeline changed while you were saving. Refresh and try again.", { status: 409 });
    }
    return new Response("Could not save the pipeline. Try again.", { status: 503 });
  }
}
