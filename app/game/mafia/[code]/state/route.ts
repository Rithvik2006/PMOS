import { headers } from "next/headers";
import { getCurrentUser } from "@/lib/auth/session";
import { getGuestPlayer } from "@/lib/games/session";
import { normalizeMafiaCode } from "@/lib/games/mafia";
import { getMafiaView, takeMafiaSignals } from "@/lib/games/mafia-server";

// The table as the signed-in player sees it. Every seat polls this, which
// is also what moves the game on when a phase's clock runs out.
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  // Asked for every moment or so by every player, so it takes the user id
  // Proxy has already verified for this request (see lib/supabase/middleware.ts)
  // instead of loading the whole profile again.
  const verifiedId = (await headers()).get("x-verified-user-id");
  const userId = verifiedId || (verifiedId === null ? (await getCurrentUser())?.id : null) || (await getGuestPlayer())?.id;
  if (!userId) return new Response("Enter your name to play", { status: 401 });
  const code = normalizeMafiaCode((await params).code);
  // A player on the call also collects the call signals waiting for them.
  const onCall = new URL(request.url).searchParams.get("call") === "1";
  const [view, signals] = code ? await Promise.all([getMafiaView(code, userId), onCall ? takeMafiaSignals(code, userId) : []]) : [null, []];
  if (!view) return new Response("No such table", { status: 404 });
  return Response.json({ view, signals: view.joined ? signals : [] }, { headers: { "Cache-Control": "no-store" } });
}
