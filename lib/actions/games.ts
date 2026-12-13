"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createGuestSession, getGamePlayer, MAX_GAME_NAME_LENGTH, requireGamePlayer } from "@/lib/games/session";
import { istToday } from "@/lib/games/ist";
import { AIESECDLE_MAX_GUESSES } from "@/lib/games/aiesecdle";
import { todaysWord, toState, type AiesecdleState } from "@/lib/games/aiesecdle-server";
import type { DeepCutsState } from "@/lib/games/deep-cuts";
import { evaluate, hasOption, parseRounds, todaysPrompts, toState as toDeepCutsState, type DeepCutsRound } from "@/lib/games/deep-cuts-server";
import type { DeepCutsPrompt } from "@/lib/games/deep-cuts-prompts";

export async function startGuestSession(_previous: string | null, form: FormData): Promise<string | null> {
  const rawName = form.get("name");
  const name = typeof rawName === "string" ? rawName.trim().replace(/\s+/gu, " ") : "";
  if (!name || name.length > MAX_GAME_NAME_LENGTH || /\p{Cc}/u.test(name)) {
    return `Enter a name between 1 and ${MAX_GAME_NAME_LENGTH} characters.`;
  }
  if (await getGamePlayer()) return null;
  try {
    await createGuestSession(name);
  } catch {
    return "Couldn't start your guest session. Try again.";
  }
  return null;
}

// ---------- AIESEC Runner ----------

// The game scores 1 point per 10px and tops out at 13px a frame at 60fps
// (78 points a second). A run can't legitimately beat that against the
// server's own clock, which stops scores typed straight into a request.
const RUNNER_MAX_POINTS_PER_SECOND = 80;
const RUNNER_GRACE_POINTS = 25;

// Called when a run starts; the returned id is needed to submit its score.
export async function startRunnerRun(): Promise<string> {
  const user = await requireGamePlayer();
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
  const user = await requireGamePlayer();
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
  const user = await requireGamePlayer();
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

// Applies one move (a tap or banking) to the prompt the player is on.
// `promptIndex` is the prompt the player thinks they're playing, so a
// stale second tab can't act on a different one.
async function playDeepCuts(
  puzzleDate: string,
  promptIndex: number,
  move: (round: DeepCutsRound, prompt: DeepCutsPrompt) => DeepCutsRound,
): Promise<DeepCutsState> {
  const user = await requireGamePlayer();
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
  const before = parseRounds(play?.rounds);
  if (evaluate(prompts, before).openIndex !== promptIndex) throw new Error("That prompt is already closed — refresh to carry on.");

  const rounds = prompts.map((_, i) => before[i] ?? { picks: [], banked: false });
  rounds[promptIndex] = move(rounds[promptIndex], prompts[promptIndex]);
  const outcome = evaluate(prompts, rounds);
  const row = {
    user_id: user.id,
    puzzle_date: today,
    rounds,
    rev: (play?.rev ?? 0) + 1,
    score: outcome.score,
    finished_at: outcome.finished ? new Date().toISOString() : null,
  };
  // Only build on the state we just read: if two tabs race, one fails
  // instead of both moves counting.
  const { data: saved, error } = play
    ? await admin
        .from("deep_cuts_plays")
        .update(row)
        .eq("user_id", user.id)
        .eq("puzzle_date", today)
        .eq("rev", play.rev)
        .select("user_id")
    : await admin.from("deep_cuts_plays").insert(row).select("user_id");
  if (error || !saved?.length) throw new Error("Couldn't save that — refresh and try again.");

  if (outcome.finished) revalidatePath("/game/deep-cuts");
  return toDeepCutsState(today, prompts, rounds);
}

// Tap an option on the prompt being played.
export async function tapDeepCuts(puzzleDate: string, promptIndex: number, optionId: string): Promise<DeepCutsState> {
  return playDeepCuts(puzzleDate, promptIndex, (round, prompt) => {
    if (!hasOption(prompt, optionId)) throw new Error("That isn't one of the options.");
    if (round.picks.includes(optionId)) throw new Error("You've already tapped that one.");
    return { ...round, picks: [...round.picks, optionId] };
  });
}

// Close the prompt being played, keeping the points it has earned.
export async function bankDeepCuts(puzzleDate: string, promptIndex: number): Promise<DeepCutsState> {
  return playDeepCuts(puzzleDate, promptIndex, (round) => ({ ...round, banked: true }));
}

// ---------- Settings ----------

export async function setHideFromLeaderboards(hidden: boolean) {
  const user = await requireGamePlayer();
  const supabase = user.guest ? createAdminClient() : await createClient();
  const { error } = await supabase
    .from("game_settings")
    .upsert({ user_id: user.id, hide_from_leaderboards: hidden, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  revalidatePath("/game");
  revalidatePath("/game/aiesecdle");
  revalidatePath("/game/deep-cuts");
}
