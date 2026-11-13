"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { istToday } from "@/lib/games/ist";
import { AIESECDLE_MAX_GUESSES } from "@/lib/games/aiesecdle";
import { todaysWord, toState, type AiesecdleState } from "@/lib/games/aiesecdle-server";
import type { DeepCutsState } from "@/lib/games/deep-cuts";
import { hasOption, scoreOf, todaysPrompts, toState as toDeepCutsState } from "@/lib/games/deep-cuts-server";

// ---------- AIESEC Runner ----------

// The game scores 1 point per 10px and tops out at 13px a frame at 60fps
// (78 points a second). A run can't legitimately beat that against the
// server's own clock, which stops scores typed straight into a request.
const RUNNER_MAX_POINTS_PER_SECOND = 80;
const RUNNER_GRACE_POINTS = 25;

// Called when a run starts; the returned id is needed to submit its score.
export async function startRunnerRun(): Promise<string> {
  const user = await requireUser();
  const admin = createAdminClient();
  // Abandoned runs (tab closed mid-game) never get a score; tidy them up.
  await admin
    .from("runner_runs")
    .delete()
    .eq("user_id", user.id)
    .is("score", null)
    .lt("started_at", new Date(Date.now() - 60 * 60 * 1000).toISOString());
  const { data, error } = await admin.from("runner_runs").insert({ user_id: user.id }).select("id").single();
  if (error) throw new Error(error.message);
  return data.id;
}

export async function finishRunnerRun(runId: string, score: number): Promise<{ accepted: boolean }> {
  const user = await requireUser();
  if (!Number.isInteger(score) || score < 0) throw new Error("Invalid score");
  const admin = createAdminClient();
  const { data: run } = await admin.from("runner_runs").select("*").eq("id", runId).maybeSingle();
  if (!run || run.user_id !== user.id || run.score !== null) return { accepted: false };

  const elapsedSeconds = (Date.now() - Date.parse(run.started_at)) / 1000;
  const accepted = score <= elapsedSeconds * RUNNER_MAX_POINTS_PER_SECOND + RUNNER_GRACE_POINTS;
  if (!accepted) {
    await admin.from("runner_runs").delete().eq("id", runId);
    return { accepted: false };
  }
  if (score === 0) {
    await admin.from("runner_runs").delete().eq("id", runId);
    return { accepted: true };
  }
  const { error } = await admin
    .from("runner_runs")
    .update({ score, finished_at: new Date().toISOString() })
    .eq("id", runId)
    .is("score", null);
  if (error) throw new Error(error.message);
  revalidatePath("/game");
  return { accepted: true };
}

// ---------- AIESECdle ----------

export async function submitAiesecdleGuess(puzzleDate: string, rawGuess: string): Promise<AiesecdleState> {
  const user = await requireUser();
  const today = istToday();
  if (puzzleDate !== today) throw new Error("A new AIESECdle has started — refresh to play today's.");
  const guess = rawGuess.trim().toUpperCase();
  const answer = await todaysWord(today);
  if (!/^[A-Z]+$/.test(guess) || guess.length !== answer.length) {
    throw new Error(`Guess a ${answer.length}-letter word.`);
  }

  const admin = createAdminClient();
  const { data: play } = await admin
    .from("aiesecdle_plays")
    .select("*")
    .eq("user_id", user.id)
    .eq("puzzle_date", today)
    .maybeSingle();
  if (play?.finished_at) throw new Error("You've already finished today's AIESECdle.");
  const guesses = [...(play?.guesses ?? []), guess];
  const solved = guess === answer;
  const finished = solved || guesses.length >= AIESECDLE_MAX_GUESSES;

  const row = {
    user_id: user.id,
    puzzle_date: today,
    guesses,
    solved,
    finished_at: finished ? new Date().toISOString() : null,
  };
  // Only append to the guesses we just read: if two tabs race, one fails
  // instead of silently dropping a guess.
  const { data: saved, error } = play
    ? await admin
        .from("aiesecdle_plays")
        .update(row)
        .eq("user_id", user.id)
        .eq("puzzle_date", today)
        .filter("guesses", "eq", `{${play.guesses.join(",")}}`)
        .select("user_id")
    : await admin.from("aiesecdle_plays").insert(row).select("user_id");
  if (error || !saved?.length) throw new Error("Couldn't save that guess — refresh and try again.");

  if (finished) revalidatePath("/game/aiesecdle");
  return toState(today, answer, guesses, solved, finished);
}

// ---------- AIESEC Deep Cuts ----------

// One pick per prompt, in order, no changing it afterwards. `promptIndex`
// is the prompt the player thinks they're answering, so a second tab can't
// answer the wrong one.
export async function submitDeepCutsPick(puzzleDate: string, promptIndex: number, optionId: string): Promise<DeepCutsState> {
  const user = await requireUser();
  const today = istToday();
  if (puzzleDate !== today) throw new Error("A new Deep Cuts has started — refresh to play today's.");
  const prompts = await todaysPrompts(today);

  const admin = createAdminClient();
  const { data: play } = await admin
    .from("deep_cuts_plays")
    .select("*")
    .eq("user_id", user.id)
    .eq("puzzle_date", today)
    .maybeSingle();
  if (play?.finished_at) throw new Error("You've already finished today's Deep Cuts.");
  const before = play?.picks ?? [];
  if (promptIndex !== before.length) throw new Error("You've already answered that one — refresh to carry on.");
  if (!hasOption(prompts[promptIndex], optionId)) throw new Error("That isn't one of the options.");

  const picks = [...before, optionId];
  const finished = picks.length >= prompts.length;
  const row = {
    user_id: user.id,
    puzzle_date: today,
    picks,
    score: scoreOf(prompts, picks),
    finished_at: finished ? new Date().toISOString() : null,
  };
  // Only append to the picks we just read: if two tabs race, one fails
  // instead of answering the same prompt twice.
  const { data: saved, error } = play
    ? await admin
        .from("deep_cuts_plays")
        .update(row)
        .eq("user_id", user.id)
        .eq("puzzle_date", today)
        .filter("picks", "eq", `{${before.join(",")}}`)
        .select("user_id")
    : await admin.from("deep_cuts_plays").insert(row).select("user_id");
  if (error || !saved?.length) throw new Error("Couldn't save that pick — refresh and try again.");

  if (finished) revalidatePath("/game/deep-cuts");
  return toDeepCutsState(today, prompts, picks);
}

// ---------- Settings ----------

export async function setHideFromLeaderboards(hidden: boolean) {
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("game_settings")
    .upsert({ user_id: user.id, hide_from_leaderboards: hidden, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  revalidatePath("/game");
  revalidatePath("/game/aiesecdle");
  revalidatePath("/game/deep-cuts");
}
