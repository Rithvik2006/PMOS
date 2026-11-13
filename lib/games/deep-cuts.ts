// AIESEC Deep Cuts rules, shared by the server (which holds the answers)
// and the client (which only learns about an option once it's tapped, and
// the rest once the prompt is closed). Safe to import anywhere.
//
// Each prompt shows a board of options, some of them right. Tap the ones
// you know: every right one is worth more than the last. Bank a prompt to
// keep what it's earned. A wrong tap costs a save; with none left it wipes
// that prompt's points.

export const DEEP_CUTS_PROMPTS_PER_DAY = 5;
export const DEEP_CUTS_POINTS_PER_PROMPT = 20;
export const DEEP_CUTS_MAX_SCORE = DEEP_CUTS_PROMPTS_PER_DAY * DEEP_CUTS_POINTS_PER_PROMPT;
// Wrong taps forgiven per day, across all five prompts.
export const DEEP_CUTS_SAVES = 2;
// Day 1 of Deep Cuts, for the puzzle number ("Deep Cuts #12").
export const DEEP_CUTS_LAUNCH_DATE = "2026-11-13";
// Scores from before the tap-and-bank rules were out of this.
export const DEEP_CUTS_LEGACY_MAX_SCORE = 250;

// Points for finding `found` of a prompt's `total` right answers. Each one
// is worth more than the one before (with five: 2, 3, 4, 5, 6), scaled so
// finding them all is always worth the same whatever the prompt's size.
export function deepCutsPoints(found: number, total: number): number {
  if (found <= 0 || total <= 0) return 0;
  const weight = (n: number) => (n * (n + 3)) / 2;
  return Math.round((DEEP_CUTS_POINTS_PER_PROMPT * weight(Math.min(found, total))) / weight(total));
}

// A score saved under the old rules, on today's scale.
export function deepCutsLegacyScore(score: number): number {
  return Math.round((score * DEEP_CUTS_MAX_SCORE) / DEEP_CUTS_LEGACY_MAX_SCORE);
}

// pending: not reached yet. open: being played. banked: closed by the
// player. complete: every right answer found. wiped: a wrong tap with no
// saves left.
export type DeepCutsStatus = "pending" | "open" | "banked" | "complete" | "wiped";

export type DeepCutsOptionView = {
  id: string;
  label: string;
  // What tapping it showed; null if it hasn't been tapped.
  tapped: "right" | "wrong" | null;
  // Whether it's a right answer. Only once the prompt is closed.
  isAnswer: boolean | null;
};

export type DeepCutsPromptView = {
  id: string;
  question: string;
  options: DeepCutsOptionView[];
  // How many of the options are right (shown up front), and how many found.
  total: number;
  found: number;
  status: DeepCutsStatus;
  points: number;
  // What the next right answer would add; null once closed.
  nextWorth: number | null;
  // A line about the answer, shown once the prompt is closed.
  fact: string | null;
};

export type DeepCutsState = {
  puzzleDate: string;
  prompts: DeepCutsPromptView[];
  score: number;
  savesLeft: number;
  finished: boolean;
  // Played under the old one-pick rules: only the total is known.
  legacy: boolean;
};

export const isClosed = (status: DeepCutsStatus) => status === "banked" || status === "complete" || status === "wiped";

export function deepCutsNumber(puzzleDate: string): number {
  const ms = Date.parse(`${puzzleDate}T00:00:00Z`) - Date.parse(`${DEEP_CUTS_LAUNCH_DATE}T00:00:00Z`);
  return Math.round(ms / 86_400_000) + 1;
}

// One square per prompt: all found, some banked, nothing, or wiped.
export function deepCutsSquare(p: Pick<DeepCutsPromptView, "status" | "found">): string {
  if (p.status === "wiped") return "🟥";
  if (p.status === "complete") return "🟩";
  return p.found > 0 ? "🟨" : "⬛";
}

// Emoji row for sharing, without giving answers away.
export function deepCutsShareText(state: DeepCutsState): string {
  const head = `AIESEC Deep Cuts #${deepCutsNumber(state.puzzleDate)} ${state.score}/${DEEP_CUTS_MAX_SCORE}`;
  return state.legacy ? head : `${head}\n\n${state.prompts.map(deepCutsSquare).join("")}`;
}
