// AIESEC Deep Cuts rules, shared by the server (which holds the answers)
// and the client (which only sees a prompt's answers once it has picked).
// Safe to import anywhere.

export const DEEP_CUTS_PROMPTS_PER_DAY = 5;
// Day 1 of Deep Cuts, for the puzzle number ("Deep Cuts #12").
export const DEEP_CUTS_LAUNCH_DATE = "2026-11-13";

// How obvious a right answer is: 1 is the one most people would say, 3 is
// the deep cut. A wrong pick is 0.
export type DeepCutsTier = 0 | 1 | 2 | 3;

export const DEEP_CUTS_POINTS: Record<DeepCutsTier, number> = { 0: 0, 1: 20, 2: 35, 3: 50 };
export const DEEP_CUTS_MAX_SCORE = DEEP_CUTS_PROMPTS_PER_DAY * DEEP_CUTS_POINTS[3];

export const DEEP_CUTS_TIER_LABELS: Record<DeepCutsTier, string> = {
  0: "Not one of them",
  1: "Well known",
  2: "Lesser known",
  3: "Deep cut",
};

export type DeepCutsOptionView = {
  id: string;
  label: string;
  // Only once the player has picked for this prompt.
  tier: DeepCutsTier | null;
};

export type DeepCutsPromptView = {
  id: string;
  question: string;
  options: DeepCutsOptionView[];
  // The option the player picked, and what it scored; null until they pick.
  pick: { optionId: string; tier: DeepCutsTier; points: number } | null;
  // A line about the answer, shown after picking.
  fact: string | null;
};

export type DeepCutsState = {
  puzzleDate: string;
  prompts: DeepCutsPromptView[];
  score: number;
  finished: boolean;
};

export function deepCutsNumber(puzzleDate: string): number {
  const ms = Date.parse(`${puzzleDate}T00:00:00Z`) - Date.parse(`${DEEP_CUTS_LAUNCH_DATE}T00:00:00Z`);
  return Math.round(ms / 86_400_000) + 1;
}

const TIER_EMOJI: Record<DeepCutsTier, string> = { 0: "⬛", 1: "🟩", 2: "🟦", 3: "🟪" };

// Emoji row for sharing: one square per prompt, without giving answers away.
export function deepCutsShareText(state: DeepCutsState): string {
  const row = state.prompts.map((p) => TIER_EMOJI[p.pick?.tier ?? 0]).join("");
  return `AIESEC Deep Cuts #${deepCutsNumber(state.puzzleDate)} ${state.score}/${DEEP_CUTS_MAX_SCORE}\n\n${row}`;
}
