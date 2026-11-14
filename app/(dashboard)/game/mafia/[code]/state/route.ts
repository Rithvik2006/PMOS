import { headers } from "next/headers";
import { getCurrentUser } from "@/lib/auth/session";
import { normalizeMafiaCode } from "@/lib/games/mafia";
import { getMafiaView } from "@/lib/games/mafia-server";

// The table as the signed-in player sees it. Every seat polls this, which
// is also what moves the game on when a phase's clock runs out.
export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  // Asked for every moment or so by every player, so it takes the user id
  // Proxy has already verified for this request (see lib/supabase/middleware.ts)
  // instead of loading the whole profile again.
  const userId = (await headers()).get("x-verified-user-id") || (await getCurrentUser())?.id;
  if (!userId) return new Response("Not signed in", { status: 401 });
  const code = normalizeMafiaCode((await params).code);
  const view = code ? await getMafiaView(code, userId) : null;
  if (!view) return new Response("No such table", { status: 404 });
  return Response.json(view, { headers: { "Cache-Control": "no-store" } });
}
