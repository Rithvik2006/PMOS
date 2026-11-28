import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { mesAccess } from "@/lib/mes/access";
import { cleanAnswer, MES_QUESTIONS, MES_ROLES } from "@/lib/mes/model";
import { mesDirectory, saveMesImport } from "@/lib/mes/server";

const mapping = z.string().max(80);
const input = z.object({
  named: z.boolean(),
  rows: z.array(z.object({
    department: mapping, team: mapping, role: mapping, person: mapping,
    name: z.string().max(200),
    answers: z.record(z.string().max(3), z.string().max(4000)),
  }).strict()).min(1).max(2000),
}).strict();

export async function POST(request: Request) {
  const access = mesAccess(await getCurrentUser());
  if (!access.upload) return new Response("Upload access required.", { status: 403 });
  if (request.headers.get("origin") !== new URL(request.url).origin || !request.headers.get("content-type")?.startsWith("application/json")) {
    return new Response("Invalid request.", { status: 400 });
  }
  if (Number(request.headers.get("content-length")) > 4_000_000) {
    return new Response("This import is too large.", { status: 413 });
  }
  try {
    const content = await request.text();
    if (content.length > 4_000_000) return new Response("This import is too large.", { status: 413 });
    const parsed = input.safeParse(JSON.parse(content));
    if (!parsed.success) return new Response("Invalid response data.", { status: 400 });
    const { named, rows } = parsed.data;
    if (!access.namedUpload && (named || rows.some((row) => row.name || row.person))) {
      return new Response("Only Administrators, the VP PM, and the LCP can import named responses.", { status: 403 });
    }
    const directory = await mesDirectory(named);
    const people = new Map(directory.people.map((person) => [person.id, person]));
    const teams = new Map(directory.teams.map((team) => [team.id, team]));
    const departments = new Set(directory.departments.map((department) => department.id));
    const cleaned = rows.map((row) => {
      const person = named ? people.get(row.person) : undefined;
      const team = teams.get(row.team) ?? teams.get(person?.team ?? "");
      const department = team?.department ?? (departments.has(row.department) ? row.department : person?.department) ?? "";
      const role = Object.hasOwn(MES_ROLES, row.role) ? row.role : person?.role ?? "";
      const answers: Record<string, string> = {};
      for (const question of MES_QUESTIONS) {
        if (answers[question.target]) continue;
        const answer = cleanAnswer(question.key, row.answers[question.key] ?? "", named);
        if (answer) answers[question.target] = answer;
      }
      return { department, team: team?.id ?? "", role, person: person?.id ?? "",
        name: named ? person?.name ?? row.name.trim() : "", answers };
    });
    return Response.json({ id: await saveMesImport({ named, rows: cleaned }) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof SyntaxError) return new Response("Invalid response data.", { status: 400 });
    return new Response("Could not save the import. Please try again.", { status: 503 });
  }
}
