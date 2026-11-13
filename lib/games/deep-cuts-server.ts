import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { istToday } from "@/lib/games/ist";
import {
  DEEP_CUTS_POINTS,
  DEEP_CUTS_PROMPTS_PER_DAY,
  type DeepCutsState,
  type DeepCutsTier,
} from "@/lib/games/deep-cuts";
import { DEEP_CUTS_PROMPTS, type DeepCutsPrompt } from "@/lib/games/deep-cuts-prompts";

const PROMPTS_BY_ID = new Map(DEEP_CUTS_PROMPTS.map((p) => [p.id, p]));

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

// The day's prompts, picked the first time anyone plays: the ones used
// longest ago (never-used first), at random among equals.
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
    const lastUsed = new Map<string, string>();
    for (const row of recent ?? []) for (const id of row.prompt_ids) if (!lastUsed.has(id)) lastUsed.set(id, row.puzzle_date);
    const picked = shuffled(DEEP_CUTS_PROMPTS, seeded(puzzleDate))
      .sort((a, b) => (lastUsed.get(a.id) ?? "").localeCompare(lastUsed.get(b.id) ?? ""))
      .slice(0, DEEP_CUTS_PROMPTS_PER_DAY)
      .map((p) => p.id);
    // If two players open the day at once, the first insert wins.
    await admin.from("deep_cuts_puzzles").upsert({ puzzle_date: puzzleDate, prompt_ids: picked }, { onConflict: "puzzle_date", ignoreDuplicates: true });
    ids = (await read()) ?? picked;
  }
  const prompts = ids.map((id) => PROMPTS_BY_ID.get(id)).filter((p): p is DeepCutsPrompt => !!p);
  if (prompts.length === 0) throw new Error("No Deep Cuts prompts available today.");
  return prompts;
}

export function tierOf(prompt: DeepCutsPrompt, optionId: string): DeepCutsTier {
  return prompt.answers.find((a) => a.id === optionId)?.tier ?? 0;
}

export function hasOption(prompt: DeepCutsPrompt, optionId: string): boolean {
  return prompt.answers.some((a) => a.id === optionId) || prompt.decoys.some((d) => d.id === optionId);
}

export function scoreOf(prompts: DeepCutsPrompt[], picks: string[]): number {
  return picks.reduce((sum, optionId, i) => sum + (prompts[i] ? DEEP_CUTS_POINTS[tierOf(prompts[i], optionId)] : 0), 0);
}

// What the browser may see: a prompt's tiers and fact only once the player
// has picked for it.
export function toState(puzzleDate: string, prompts: DeepCutsPrompt[], picks: string[]): DeepCutsState {
  return {
    puzzleDate,
    prompts: prompts.map((prompt, i) => {
      const picked = picks[i] ?? null;
      const options = shuffled(
        [...prompt.answers.map((a) => ({ id: a.id, label: a.label, tier: a.tier as DeepCutsTier })), ...prompt.decoys.map((d) => ({ id: d.id, label: d.label, tier: 0 as DeepCutsTier }))],
        seeded(`${puzzleDate}:${prompt.id}`),
      );
      const tier = picked ? tierOf(prompt, picked) : 0;
      return {
        id: prompt.id,
        question: prompt.question,
        options: options.map((o) => ({ id: o.id, label: o.label, tier: picked ? o.tier : null })),
        pick: picked ? { optionId: picked, tier, points: DEEP_CUTS_POINTS[tier] } : null,
        fact: picked ? prompt.fact : null,
      };
    }),
    score: scoreOf(prompts, picks),
    finished: picks.length >= prompts.length,
  };
}

// The signed-in player's game today. Server-only: callers pass the id of
// the user they already authenticated.
export async function getDeepCutsState(userId: string): Promise<DeepCutsState> {
  const puzzleDate = istToday();
  const prompts = await todaysPrompts(puzzleDate);
  const { data: play } = await createAdminClient()
    .from("deep_cuts_plays")
    .select("picks")
    .eq("user_id", userId)
    .eq("puzzle_date", puzzleDate)
    .maybeSingle();
  return toState(puzzleDate, prompts, play?.picks ?? []);
}
