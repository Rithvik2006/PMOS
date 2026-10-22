import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { istToday } from "@/lib/games/ist";
import { evaluateGuess, type EvaluatedGuess } from "@/lib/games/aiesecdle";

export type AiesecdleState = {
  puzzleDate: string;
  length: number;
  guesses: EvaluatedGuess[];
  finished: boolean;
  solved: boolean;
  // Only once the player has finished today's puzzle.
  answer: string | null;
};

// Today's word, picked on first play. Never sent to the browser while the
// player is still guessing.
export async function todaysWord(puzzleDate: string): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("aiesecdle_word_for", { p_date: puzzleDate });
  if (error || !data) throw new Error(error?.message ?? "No word available today.");
  return data;
}

export function toState(puzzleDate: string, answer: string, guesses: string[], solved: boolean, finished: boolean): AiesecdleState {
  return {
    puzzleDate,
    length: answer.length,
    guesses: guesses.map((word) => ({ word, states: evaluateGuess(word, answer) })),
    finished,
    solved,
    answer: finished ? answer : null,
  };
}

// The signed-in player's game today. Server-only: callers pass the id of
// the user they already authenticated.
export async function getAiesecdleState(userId: string): Promise<AiesecdleState> {
  const puzzleDate = istToday();
  const answer = await todaysWord(puzzleDate);
  const { data: play } = await createAdminClient()
    .from("aiesecdle_plays")
    .select("*")
    .eq("user_id", userId)
    .eq("puzzle_date", puzzleDate)
    .maybeSingle();
  return toState(puzzleDate, answer, play?.guesses ?? [], !!play?.solved, !!play?.finished_at);
}
