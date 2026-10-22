// AIESECdle rules, shared by the server (which holds the answer) and the
// client (which only ever sees evaluated guesses). Safe to import anywhere.

export const AIESECDLE_MAX_GUESSES = 6;
// Day 1 of AIESECdle, for the puzzle number ("AIESECdle #12").
export const AIESECDLE_LAUNCH_DATE = "2026-10-22";

export type LetterState = "correct" | "present" | "absent";
export type EvaluatedGuess = { word: string; states: LetterState[] };

// Wordle scoring: exact matches first, then each remaining letter is
// "present" only as many times as it's still unaccounted for in the answer
// (so a guess with two Es against an answer with one E marks one of them).
export function evaluateGuess(guess: string, answer: string): LetterState[] {
  const states: LetterState[] = Array.from({ length: guess.length }, () => "absent");
  const remaining = new Map<string, number>();
  for (let i = 0; i < answer.length; i++) {
    if (guess[i] === answer[i]) states[i] = "correct";
    else remaining.set(answer[i], (remaining.get(answer[i]) ?? 0) + 1);
  }
  for (let i = 0; i < guess.length; i++) {
    if (states[i] === "correct") continue;
    const left = remaining.get(guess[i]) ?? 0;
    if (left > 0) {
      states[i] = "present";
      remaining.set(guess[i], left - 1);
    }
  }
  return states;
}

export function puzzleNumber(puzzleDate: string): number {
  const ms = Date.parse(`${puzzleDate}T00:00:00Z`) - Date.parse(`${AIESECDLE_LAUNCH_DATE}T00:00:00Z`);
  return Math.round(ms / 86_400_000) + 1;
}

// Points for the weekly board: solving in 1 guess = 6 points ... 6 guesses = 1.
export function aiesecdlePoints(solved: boolean, guessCount: number): number {
  return solved ? AIESECDLE_MAX_GUESSES + 1 - guessCount : 0;
}

// Current and best run of consecutive solved days. The current streak
// survives until the end of today: solving yesterday but not yet today
// keeps it alive.
export function streaks(solvedDates: string[], today: string): { current: number; best: number } {
  const days = new Set(solvedDates);
  const sorted = [...days].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  let current = 0;
  let cursor = days.has(today) ? today : addDays(today, -1);
  while (days.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }
  return { current, best };
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Emoji grid for sharing, Wordle-style.
export function shareText(puzzleDate: string, guesses: EvaluatedGuess[], solved: boolean): string {
  const rows = guesses.map((g) => g.states.map((s) => (s === "correct" ? "🟩" : s === "present" ? "🟨" : "⬛")).join(""));
  return `AIESECdle #${puzzleNumber(puzzleDate)} ${solved ? guesses.length : "X"}/${AIESECDLE_MAX_GUESSES}\n\n${rows.join("\n")}`;
}
