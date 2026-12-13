import { getGamePlayer } from "@/lib/games/session";
import { MAFIA_MAX_PLAYERS, normalizeMafiaCode, parseMafiaSignal } from "@/lib/games/mafia";
import { getMafiaView, mafiaIceServers, sendMafiaSignal } from "@/lib/games/mafia-server";

type Context = { params: Promise<{ code: string }> };

export async function GET(_request: Request, { params }: Context) {
  const player = await getGamePlayer();
  if (!player) return new Response("Enter your name to play.", { status: 401 });
  const code = normalizeMafiaCode((await params).code);
  if (!code || !(await getMafiaView(code, player.id))?.joined) {
    return new Response("Join the table to start a call.", { status: 403 });
  }
  return Response.json(await mafiaIceServers(), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request, { params }: Context) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return new Response(null, { status: 415 });
  }
  const player = await getGamePlayer();
  if (!player) return new Response(null, { status: 401 });
  const code = normalizeMafiaCode((await params).code);
  const body = await request.json().catch(() => null);
  const toIds: unknown = body?.toIds;
  const signal = parseMafiaSignal(body?.signal);
  if (!code || !signal || !Array.isArray(toIds) || toIds.length > MAFIA_MAX_PLAYERS ||
      toIds.some((id) => typeof id !== "string")) {
    return new Response(null, { status: 400 });
  }
  const sent = await sendMafiaSignal(code, player.id, toIds, signal);
  return new Response(null, { status: sent ? 204 : 403 });
}
