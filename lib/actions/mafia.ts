"use server";

import { requireGamePlayer } from "@/lib/games/session";
import { normalizeMafiaCode, parseMafiaSignal, type MafiaChannel, type MafiaResult } from "@/lib/games/mafia";
import {
  MafiaError,
  joinMafia,
  mafiaCallVote,
  mafiaNightAct,
  mafiaReady,
  mafiaSay,
  mafiaVote,
  playMafiaAgain,
  startMafia,
  stopMafia,
  type MafiaState,
  type Rng,
} from "@/lib/games/mafia-engine";
import { changeMafiaTable, createMafiaTable, getMafiaView, leaveMafiaTable, mafiaIceServers, sendMafiaSignal } from "@/lib/games/mafia-server";

// Mafia moves. Each one checks who is asking, applies the move on the
// server's copy of the game and returns only that player's view. Refusals
// come back as { ok: false } so the reason reaches the player.

type Move = (state: MafiaState, userId: string, table: { hostId: string }, now: number, rng: Rng) => void;

async function play(rawCode: string, move: Move): Promise<MafiaResult> {
  const user = await requireGamePlayer();
  const code = normalizeMafiaCode(rawCode);
  if (!code) return { ok: false, error: "That isn't a table code." };
  try {
    const view = await changeMafiaTable(code, user.id, (state, table, now, rng) => move(state, user.id, table, now, rng));
    return view ? { ok: true, view } : { ok: false, error: "That table doesn't exist any more." };
  } catch (e) {
    if (e instanceof MafiaError) return { ok: false, error: e.message };
    throw e;
  }
}

const hostOnly = (userId: string, table: { hostId: string }) => {
  if (table.hostId !== userId) throw new MafiaError("Only the host can do that.");
};

export async function openMafiaTable(): Promise<{ code: string }> {
  const user = await requireGamePlayer();
  return { code: await createMafiaTable({ id: user.id, name: user.full_name }) };
}

export async function joinMafiaTable(code: string): Promise<MafiaResult> {
  const user = await requireGamePlayer();
  return play(code, (state) => joinMafia(state, { id: user.id, name: user.full_name }));
}

export async function leaveMafia(rawCode: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireGamePlayer();
  const code = normalizeMafiaCode(rawCode);
  if (!code) return { ok: false, error: "That isn't a table code." };
  try {
    await leaveMafiaTable(code, user.id);
    return { ok: true };
  } catch (e) {
    if (e instanceof MafiaError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function startMafiaGame(code: string): Promise<MafiaResult> {
  return play(code, (state, userId, table, now, rng) => {
    hostOnly(userId, table);
    startMafia(state, now, rng);
  });
}

export async function mafiaNightPick(code: string, targetId: string): Promise<MafiaResult> {
  return play(code, (state, userId) => mafiaNightAct(state, userId, targetId));
}

export async function mafiaReadyToVote(code: string): Promise<MafiaResult> {
  return play(code, (state, userId) => mafiaReady(state, userId));
}

export async function mafiaCallTheVote(code: string): Promise<MafiaResult> {
  return play(code, (state, userId, table, now) => {
    hostOnly(userId, table);
    mafiaCallVote(state, now);
  });
}

export async function mafiaCastVote(code: string, targetId: string): Promise<MafiaResult> {
  return play(code, (state, userId) => mafiaVote(state, userId, targetId));
}

export async function mafiaSend(code: string, channel: MafiaChannel, text: string): Promise<MafiaResult> {
  if (channel !== "table" && channel !== "mafia" && channel !== "ghost") return { ok: false, error: "You can't talk there." };
  return play(code, (state, userId, _table, now) => mafiaSay(state, userId, channel, String(text), now));
}

// ---------- The call ----------

// What a browser needs before it joins the table's call.
export async function mafiaCallConfig(rawCode: string): Promise<Awaited<ReturnType<typeof mafiaIceServers>>> {
  const player = await requireGamePlayer();
  const code = normalizeMafiaCode(rawCode);
  if (!code || !(await getMafiaView(code, player.id))?.joined) throw new Error("Join the table to start a call.");
  return mafiaIceServers();
}

// Passes a call setup message to other players at the same table.
export async function mafiaSignal(rawCode: string, toIds: string[], rawSignal: unknown): Promise<{ ok: boolean }> {
  const user = await requireGamePlayer();
  const code = normalizeMafiaCode(rawCode);
  const signal = parseMafiaSignal(rawSignal);
  if (!code || !signal || !Array.isArray(toIds) || toIds.length > 32 || toIds.some((id) => typeof id !== "string")) return { ok: false };
  return { ok: await sendMafiaSignal(code, user.id, toIds, signal) };
}

export async function mafiaPlayAgain(code: string): Promise<MafiaResult> {
  return play(code, (state, userId, table, now) => {
    hostOnly(userId, table);
    playMafiaAgain(state, now);
  });
}

export async function mafiaEndGame(code: string): Promise<MafiaResult> {
  return play(code, (state, userId, table) => {
    hostOnly(userId, table);
    stopMafia(state);
  });
}
