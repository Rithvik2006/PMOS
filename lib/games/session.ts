import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getCurrentUser } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const COOKIE = "pmos_game_session";
const SESSION_MAX_AGE = 30 * 24 * 60 * 60;
export const MAX_GAME_NAME_LENGTH = 40;

export type GamePlayer = {
  id: string;
  full_name: string;
  team_member_id: string | null;
  guest: boolean;
};

const sessionHash = (token: string) => createHash("sha256").update(token).digest("hex");

export const getGuestPlayer = cache(async (): Promise<GamePlayer | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const { data, error } = await createAdminClient()
    .from("game_players")
    .select("id, display_name")
    .eq("session_hash", sessionHash(token))
    .gte("created_at", new Date(Date.now() - SESSION_MAX_AGE * 1000).toISOString())
    .maybeSingle();
  if (error) throw new Error("Couldn't load your guest session.");
  if (!data?.display_name) return null;
  return { id: data.id, full_name: data.display_name, team_member_id: null, guest: true };
});

export const getGamePlayer = cache(async (): Promise<GamePlayer | null> => {
  const user = await getCurrentUser();
  if (!user) return getGuestPlayer();
  if (user.must_change_password) redirect("/set-password");
  return { id: user.id, full_name: user.full_name, team_member_id: user.team_member_id, guest: false };
});

export const requireGamePlayer = cache(async (): Promise<GamePlayer> => {
  const player = await getGamePlayer();
  if (!player) throw new Error("Enter your name to play.");
  // A term reset clears the game registry while retaining some member accounts.
  if (!player.guest) {
    const { error } = await createAdminClient().from("game_players")
      .upsert({ id: player.id, member_id: player.id }, { onConflict: "id", ignoreDuplicates: true });
    if (error) throw new Error("Couldn't load your game profile.");
  }
  return player;
});

export async function getGameSettings(player: GamePlayer) {
  const supabase = player.guest ? createAdminClient() : await createClient();
  const { data } = await supabase.from("game_settings").select("hide_from_leaderboards").eq("user_id", player.id).maybeSingle();
  return data;
}

export async function createGuestSession(name: string) {
  const token = randomBytes(32).toString("hex");
  const { error } = await createAdminClient()
    .from("game_players")
    .insert({ display_name: name, session_hash: sessionHash(token) });
  if (error) throw new Error("Couldn't start your guest session.");

  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/game",
    maxAge: SESSION_MAX_AGE,
  });
}
