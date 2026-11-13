import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { istToday } from "@/lib/games/ist";
import {
  DEEP_CUTS_PROMPTS_PER_DAY,
  DEEP_CUTS_SAVES,
  deepCutsLegacyScore,
  deepCutsPoints,
  isClosed,
  type DeepCutsState,
  type DeepCutsStatus,
} from "@/lib/games/deep-cuts";
import { DEEP_CUTS_PROMPTS, type DeepCutsPrompt } from "@/lib/games/deep-cuts-prompts";
import { RETIRED_DEEP_CUTS_PROMPTS } from "@/lib/games/deep-cuts-retired-prompts";

// Retired prompts are never picked for a new day, but days that used them
// still resolve.
const PROMPTS_BY_ID = new Map([...RETIRED_DEEP_CUTS_PROMPTS, ...DEEP_CUTS_PROMPTS].map((p) => [p.id, p]));

// What a play stores per prompt: the options tapped, in order, and whether
// the player banked it. Everything else is worked out from the prompts.
export type DeepCutsRound = { picks: string[]; banked: boolean };

export function parseRounds(value: unknown): DeepCutsRound[] {
  if (!Array.isArray(value)) return [];
  return value.map((r) => {
    const round = (r ?? {}) as { picks?: unknown; banked?: unknown };
    return { picks: Array.isArray(round.picks) ? round.picks.filter((p): p is string => typeof p === "string") : [], banked: round.banked === true };
  });
}

// A small seeded generator, so everyone sees a day's options in the same
// (shuffled) order without storing it.
function seeded(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Picks a day's prompts: the ones used longest ago (never-used first), at
// random among equals, from different topics and never two with the same
// question wording. `recent` is earlier days' puzzles, newest first.
export function pickPrompts(puzzleDate: string, recent: { puzzle_date: string; prompt_ids: string[] }[]): string[] {
  const lastUsed = new Map<string, string>();
  for (const row of recent) for (const id of row.prompt_ids) if (!lastUsed.has(id)) lastUsed.set(id, row.puzzle_date);
  const ordered = shuffled(DEEP_CUTS_PROMPTS, seeded(puzzleDate)).sort((a, b) =>
    (lastUsed.get(a.id) ?? "").localeCompare(lastUsed.get(b.id) ?? ""),
  );
  const picked: DeepCutsPrompt[] = [];
  for (const prompt of ordered) {
    if (picked.length >= DEEP_CUTS_PROMPTS_PER_DAY) break;
    if (picked.some((p) => p.question === prompt.question || (p.topic && p.topic === prompt.topic))) continue;
    picked.push(prompt);
  }
  // Fewer topics than slots: fill up with whatever is next.
  for (const prompt of ordered) {
    if (picked.length >= DEEP_CUTS_PROMPTS_PER_DAY) break;
    if (!picked.includes(prompt)) picked.push(prompt);
  }
  return picked.map((p) => p.id);
}

// The day's prompts, fixed the first time anyone plays that day.
export async function todaysPrompts(puzzleDate: string): Promise<DeepCutsPrompt[]> {
  const admin = createAdminClient();
  const read = async () => {
    const { data } = await admin.from("deep_cuts_puzzles").select("prompt_ids").eq("puzzle_date", puzzleDate).maybeSingle();
    return data?.prompt_ids ?? null;
  };
  let ids = await read();
  if (!ids) {
    const { data: recent } = await admin
      .from("deep_cuts_puzzles")
      .select("puzzle_date, prompt_ids")
      .lt("puzzle_date", puzzleDate)
      .order("puzzle_date", { ascending: false })
      .limit(DEEP_CUTS_PROMPTS.length);
    const picked = pickPrompts(puzzleDate, recent ?? []);
    // If two players open the day at once, the first insert wins.
    await admin.from("deep_cuts_puzzles").upsert({ puzzle_date: puzzleDate, prompt_ids: picked }, { onConflict: "puzzle_date", ignoreDuplicates: true });
    ids = (await read()) ?? picked;
  }
  const prompts = ids.map((id) => PROMPTS_BY_ID.get(id)).filter((p): p is DeepCutsPrompt => !!p);
  if (prompts.length === 0) throw new Error("No Deep Cuts prompts available today.");
  return prompts;
}

export function hasOption(prompt: DeepCutsPrompt, optionId: string): boolean {
  return prompt.answers.some((a) => a.id === optionId) || prompt.decoys.some((d) => d.id === optionId);
}

export type DeepCutsOutcome = {
  rounds: { status: DeepCutsStatus; found: number; points: number }[];
  score: number;
  savesLeft: number;
  // The prompt being played, or -1 once all are closed.
  openIndex: number;
  finished: boolean;
};

// Replays a play's taps against the day's prompts. Prompts are played in
// order; a wrong tap uses one of the day's saves, and with none left it
// wipes that prompt.
export function evaluate(prompts: DeepCutsPrompt[], rounds: DeepCutsRound[]): DeepCutsOutcome {
  let savesLeft = DEEP_CUTS_SAVES;
  let openIndex = -1;
  const out = prompts.map((prompt, i) => {
    if (openIndex !== -1) return { status: "pending" as DeepCutsStatus, found: 0, points: 0 };
    const round = rounds[i] ?? { picks: [], banked: false };
    const answers = new Set(prompt.answers.map((a) => a.id));
    let found = 0;
    let wiped = false;
    for (const pick of round.picks) {
      if (answers.has(pick)) found += 1;
      else if (savesLeft > 0) savesLeft -= 1;
      else {
        wiped = true;
        break;
      }
    }
    const status: DeepCutsStatus = wiped ? "wiped" : found >= answers.size ? "complete" : round.banked ? "banked" : "open";
    if (status === "open") openIndex = i;
    return { status, found, points: wiped ? 0 : deepCutsPoints(found, answers.size) };
  });
  return { rounds: out, score: out.reduce((sum, r) => sum + r.points, 0), savesLeft, openIndex, finished: openIndex === -1 };
}

// What the browser may see: whether an option is right only once it has
// been tapped, and the rest of a prompt once it's closed.
export function toState(puzzleDate: string, prompts: DeepCutsPrompt[], rounds: DeepCutsRound[]): DeepCutsState {
  const outcome = evaluate(prompts, rounds);
  return {
    puzzleDate,
    prompts: prompts.map((prompt, i) => {
      const { status, found, points } = outcome.rounds[i];
      const closed = isClosed(status);
      const answers = new Set(prompt.answers.map((a) => a.id));
      const tapped = new Set(status === "pending" ? [] : (rounds[i]?.picks ?? []));
      const options = shuffled([...prompt.answers, ...prompt.decoys], seeded(`${puzzleDate}:${prompt.id}`));
      return {
        id: prompt.id,
        question: prompt.question,
        // A prompt that hasn't been reached keeps its board to itself.
        options:
          status === "pending"
            ? []
            : options.map((o) => ({
                id: o.id,
                label: o.label,
                tapped: tapped.has(o.id) ? (answers.has(o.id) ? ("right" as const) : ("wrong" as const)) : null,
                isAnswer: closed ? answers.has(o.id) : null,
              })),
        total: answers.size,
        found,
        status,
        points,
        nextWorth: status === "open" ? deepCutsPoints(found + 1, answers.size) - points : null,
        fact: closed ? prompt.fact : null,
      };
    }),
    score: outcome.score,
    savesLeft: outcome.savesLeft,
    finished: outcome.finished,
    legacy: false,
  };
}

// A play finished under the old one-pick rules: its total, on today's scale,
// and nothing per prompt.
function legacyState(puzzleDate: string, prompts: DeepCutsPrompt[], score: number): DeepCutsState {
  return {
    puzzleDate,
    prompts: prompts.map((prompt) => ({
      id: prompt.id,
      question: prompt.question,
      options: [],
      total: prompt.answers.length,
      found: 0,
      status: "banked",
      points: 0,
      nextWorth: null,
      fact: prompt.fact,
    })),
    score: deepCutsLegacyScore(score),
    savesLeft: 0,
    finished: true,
    legacy: true,
  };
}

// The signed-in player's game today. Server-only: callers pass the id of
// the user they already authenticated.
export async function getDeepCutsState(userId: string): Promise<DeepCutsState> {
  const puzzleDate = istToday();
  const prompts = await todaysPrompts(puzzleDate);
  const { data: play } = await createAdminClient()
    .from("deep_cuts_plays")
    .select("rounds, score, finished_at")
    .eq("user_id", userId)
    .eq("puzzle_date", puzzleDate)
    .maybeSingle();
  if (play && play.rounds === null && play.finished_at) return legacyState(puzzleDate, prompts, play.score);
  return toState(puzzleDate, prompts, parseRounds(play?.rounds));
}
