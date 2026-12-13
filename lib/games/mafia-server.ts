import "server-only";
import { randomInt } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/types/database.types";
import {
  MAFIA_CODE_ALPHABET,
  MAFIA_CODE_LENGTH,
  MAFIA_DEFAULT_CAPACITY,
  MAFIA_MAX_PLAYERS,
  parseMafiaSignal,
  type MafiaCapacity,
  type MafiaIncomingSignal,
  type MafiaSignal,
  type MafiaView,
} from "@/lib/games/mafia";
import { advanceMafia, leaveMafia, mafiaView, newMafiaState, type MafiaState, type Rng } from "@/lib/games/mafia-engine";

// Where Mafia tables are kept. Rows are read and written with the service
// role (the table has no policies), so every function here takes the
// signed-in user's id and only ever hands back that user's view.

const rng: Rng = (n) => randomInt(n);
const statusOf = (state: MafiaState) => (state.phase === "lobby" ? "lobby" : state.phase === "ended" ? "ended" : "playing");
// Tables nobody has touched for this long are cleared away.
const STALE_MS = 24 * 60 * 60 * 1000;

type Table = { code: string; hostId: string; rev: number; state: MafiaState };

async function load(code: string): Promise<Table | null> {
  const { data } = await createAdminClient().from("mafia_games").select("code, host_id, rev, state").eq("code", code).maybeSingle();
  return data ? { code: data.code, hostId: data.host_id, rev: data.rev, state: data.state as unknown as MafiaState } : null;
}

// Writes only on top of the revision that was read; false means someone
// else got there first.
async function save(table: Table): Promise<boolean> {
  const { data, error } = await createAdminClient()
    .from("mafia_games")
    .update({
      host_id: table.hostId,
      state: table.state as unknown as Json,
      status: statusOf(table.state),
      rev: table.rev + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("code", table.code)
    .eq("rev", table.rev)
    .select("code");
  if (error) throw new Error(error.message);
  return !!data?.length;
}

export async function createMafiaTable(host: { id: string; name: string }, capacity: MafiaCapacity): Promise<string> {
  const admin = createAdminClient();
  await admin.from("mafia_games").delete().lt("updated_at", new Date(Date.now() - STALE_MS).toISOString());
  // Reuse a waiting table of the selected size, including older 16-seat tables.
  const { data: open, error: lookupError } = await admin.from("mafia_games")
    .select("code, state").eq("host_id", host.id).eq("status", "lobby");
  if (lookupError) throw new Error(lookupError.message);
  const matching = open.find((row) => ((row.state as unknown as MafiaState).capacity ?? MAFIA_DEFAULT_CAPACITY) === capacity);
  if (matching) return matching.code;

  const state = newMafiaState(host, Date.now(), capacity);
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = Array.from({ length: MAFIA_CODE_LENGTH }, () => MAFIA_CODE_ALPHABET[randomInt(MAFIA_CODE_ALPHABET.length)]).join("");
    const { error } = await admin.from("mafia_games").insert({ code, host_id: host.id, state: state as unknown as Json });
    if (!error) return code;
    if (error.code !== "23505") throw new Error(error.message);
  }
  throw new Error("Couldn't open a table — try again.");
}

export async function listOpenMafiaRooms(guest: boolean) {
  const admin = createAdminClient();
  const freshSince = new Date(Date.now() - STALE_MS).toISOString();
  const rooms: { code: string; playerCount: number; capacity: MafiaCapacity }[] = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await admin.from("mafia_games").select("code, state, game_players!inner()")
      .filter("game_players.member_id", guest ? "is" : "not.is", null)
      .eq("status", "lobby").gte("updated_at", freshSince).order("updated_at", { ascending: false })
      .order("code").range(offset, offset + pageSize - 1);
    if (error) return null;
    for (const row of data) {
      const state = row.state as unknown as MafiaState;
      if (state.phase !== "lobby") continue;
      rooms.push({ code: row.code, playerCount: state.players.length, capacity: state.capacity ?? MAFIA_DEFAULT_CAPACITY });
    }
    if (data.length < pageSize) return rooms;
  }
}

// The table as `userId` sees it, moved on first if a clock has run out.
// Null when there's no such table.
export async function getMafiaView(code: string, userId: string): Promise<MafiaView | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const table = await load(code);
    if (!table) return null;
    const now = Date.now();
    if (!advanceMafia(table.state, now, rng)) return mafiaView(table.state, table, userId, now);
    if (await save(table)) return mafiaView(table.state, { ...table, rev: table.rev + 1 }, userId, now);
  }
  const table = await load(code);
  return table ? mafiaView(table.state, table, userId, Date.now()) : null;
}

// Applies one move to a table and returns the mover's new view. `move`
// throws a MafiaError to refuse; it may run more than once if two players
// act at the same moment.
export async function changeMafiaTable(
  code: string,
  userId: string,
  move: (state: MafiaState, table: { hostId: string }, now: number, rng: Rng) => void,
): Promise<MafiaView | null> {
  let maxAttempts = 6;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const table = await load(code);
    if (!table) return null;
    const largeTable = table.state.capacity === MAFIA_MAX_PLAYERS;
    maxAttempts = largeTable ? 12 : 6;
    const now = Date.now();
    advanceMafia(table.state, now, rng);
    move(table.state, table, now, rng);
    advanceMafia(table.state, now, rng);
    if (await save(table)) return mafiaView(table.state, { ...table, rev: table.rev + 1 }, userId, now);
    // Give simultaneous joins and votes at larger tables time to spread out.
    if (largeTable && attempt + 1 < maxAttempts) await delay(randomInt(25, 50 * (attempt + 1)));
  }
  throw new Error("The table is busy — try again.");
}

// ---------- The call ----------

// A signal nobody has collected after this long is thrown away.
const SIGNAL_STALE_MS = 60_000;

// Leaves a call signal for other players at the table. Returns false if the
// sender isn't at the table; receivers who aren't are skipped.
export async function sendMafiaSignal(code: string, fromId: string, toIds: string[], signal: MafiaSignal): Promise<boolean> {
  const table = await load(code);
  const seated = new Set(table?.state.players.map((p) => p.id));
  if (!seated.has(fromId)) return false;
  const rows = [...new Set(toIds)]
    .filter((id) => id !== fromId && seated.has(id))
    .map((to_id) => ({ code, from_id: fromId, to_id, payload: signal as unknown as Json }));
  if (rows.length === 0) return true;
  const { error } = await createAdminClient().from("mafia_signals").insert(rows);
  if (error) throw new Error(error.message);
  return true;
}

// Hands a player the signals waiting for them, oldest first, and removes them.
export async function takeMafiaSignals(code: string, userId: string): Promise<MafiaIncomingSignal[]> {
  const { data } = await createAdminClient()
    .from("mafia_signals")
    .delete()
    .eq("code", code)
    .eq("to_id", userId)
    .select("id, from_id, payload, created_at");
  const fresh = Date.now() - SIGNAL_STALE_MS;
  return (data ?? [])
    .filter((row) => Date.parse(row.created_at) >= fresh)
    .sort((a, b) => a.id - b.id)
    .flatMap((row) => {
      const signal = parseMafiaSignal(row.payload);
      return signal ? [{ from: row.from_id, signal }] : [];
    });
}

export type MafiaIceServer = { urls: string | string[]; username?: string; credential?: string };

// Enough for most home and office networks: it tells each browser its
// public address so two of them can link directly.
const DIRECT_ONLY: MafiaIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
// How long a relay login handed to a browser stays valid.
const RELAY_TTL_SECONDS = 6 * 60 * 60;

// Where browsers ask for help finding each other, and (when a relay is set
// up) the relay their call can pass through on networks that block direct
// links, such as some mobile data and campus Wi-Fi.
//
// With CLOUDFLARE_TURN_KEY_ID and CLOUDFLARE_TURN_API_TOKEN set, each
// player joining a call gets a short-lived login for Cloudflare's relay;
// the key itself never leaves the server. MAFIA_ICE_SERVERS (a JSON list)
// overrides everything, for a relay from somewhere else.
export async function mafiaIceServers(): Promise<{ iceServers: MafiaIceServer[]; relay: boolean }> {
  try {
    const custom = JSON.parse(process.env.MAFIA_ICE_SERVERS ?? "null");
    if (Array.isArray(custom) && custom.length > 0) {
      const servers = custom.filter((server): server is MafiaIceServer =>
        !!server && [server.urls].flat().every((url) => typeof url === "string" && /^(stun|stuns|turn|turns):/.test(url)) &&
        [server.urls].flat().length > 0);
      if (servers.length) return {
        iceServers: servers,
        relay: servers.some((server) => [server.urls].flat().some((url) => /^turns?:/.test(url))),
      };
    }
  } catch {
    // Not valid JSON: carry on as if it weren't set.
  }

  const keyId = process.env.CLOUDFLARE_TURN_KEY_ID;
  const token = process.env.CLOUDFLARE_TURN_API_TOKEN;
  if (!keyId || !token) return { iceServers: DIRECT_ONLY, relay: false };
  try {
    const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: RELAY_TTL_SECONDS }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`relay login refused (${res.status})`);
    const body = (await res.json()) as { iceServers?: MafiaIceServer[] };
    const iceServers = (body.iceServers ?? [])
      .map((server) => ({
        ...server,
        // Browsers refuse port 53, and waiting on it would slow every call down.
        urls: [server.urls].flat().filter((url) => !/:53(\?|$)/.test(url)),
      }))
      .filter((server) => server.urls.length > 0);
    if (!iceServers.some((server) => server.credential)) throw new Error("no relay in the reply");
    return { iceServers, relay: true };
  } catch (e) {
    // The call still works on most networks without the relay.
    console.error("Mafia call: couldn't get a relay login, falling back to direct links only.", e instanceof Error ? e.message : e);
    return { iceServers: DIRECT_ONLY, relay: false };
  }
}

// Takes a player off a table. The host's seat passes to the next player;
// an empty table is removed. Returns false when the table is gone.
export async function leaveMafiaTable(code: string, userId: string): Promise<boolean> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const table = await load(code);
    if (!table) return false;
    advanceMafia(table.state, Date.now(), rng);
    if (!table.state.players.some((p) => p.id === userId)) return true;
    if (!leaveMafia(table.state, userId)) {
      await createAdminClient().from("mafia_games").delete().eq("code", code).eq("rev", table.rev);
      return false;
    }
    if (table.hostId === userId) table.hostId = table.state.players[0].id;
    if (await save(table)) return true;
  }
  throw new Error("The table is busy — try again.");
}
