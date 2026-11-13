"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { submitDeepCutsPick } from "@/lib/actions/games";
import {
  DEEP_CUTS_MAX_SCORE,
  DEEP_CUTS_POINTS,
  DEEP_CUTS_TIER_LABELS,
  deepCutsShareText,
  type DeepCutsPromptView,
  type DeepCutsState,
  type DeepCutsTier,
} from "@/lib/games/deep-cuts";
import { cn } from "@/lib/utils";

// Tier colours, matching the squares in the shared result.
const TIER_STYLE: Record<DeepCutsTier, string> = {
  0: "border-muted-foreground/40 bg-muted-foreground/40 text-white",
  1: "border-[#0F9D58] bg-[#0F9D58] text-white",
  2: "border-[#1A73E8] bg-[#1A73E8] text-white",
  3: "border-[#8E24AA] bg-[#8E24AA] text-white",
};
const TIER_OUTLINE: Record<DeepCutsTier, string> = {
  0: "border-border text-muted-foreground",
  1: "border-[#0F9D58] text-foreground",
  2: "border-[#1A73E8] text-foreground",
  3: "border-[#8E24AA] text-foreground",
};

export function DeepCutsGame({ initial }: { initial: DeepCutsState }) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [pending, startTransition] = useTransition();
  // The first prompt without a pick is the one being played.
  const currentIndex = state.prompts.findIndex((p) => !p.pick);

  function pick(promptIndex: number, optionId: string) {
    if (pending) return;
    startTransition(async () => {
      try {
        const next = await submitDeepCutsPick(state.puzzleDate, promptIndex, optionId);
        setState(next);
        const picked = next.prompts[promptIndex].pick;
        if (picked) {
          if (picked.tier === 0) toast.error("Not one of them — 0 points.");
          else toast.success(`${DEEP_CUTS_TIER_LABELS[picked.tier]}! +${picked.points}`);
        }
        if (next.finished) router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't save that pick");
      }
    });
  }

  async function share() {
    try {
      await navigator.clipboard.writeText(deepCutsShareText(state));
      toast.success("Result copied — paste it in your team group!");
    } catch {
      toast.error("Couldn't copy to the clipboard");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-lg font-semibold tabular-nums" aria-label="Score">
          {state.score} <span className="text-muted-foreground text-sm font-normal">/ {DEEP_CUTS_MAX_SCORE} points</span>
        </p>
        <div className="text-muted-foreground flex flex-wrap gap-3 text-xs">
          {([1, 2, 3] as const).map((tier) => (
            <span key={tier} className="flex items-center gap-1.5">
              <span className={cn("size-3 rounded-sm border", TIER_STYLE[tier])} />
              {DEEP_CUTS_TIER_LABELS[tier]} +{DEEP_CUTS_POINTS[tier]}
            </span>
          ))}
        </div>
      </div>

      {state.prompts.map((prompt, i) => (
        <PromptCard
          key={prompt.id}
          number={i + 1}
          prompt={prompt}
          // Later prompts stay closed until the ones before are answered.
          locked={currentIndex !== -1 && i > currentIndex}
          disabled={pending}
          onPick={(optionId) => pick(i, optionId)}
        />
      ))}

      {state.finished && (
        <div className="space-y-2 text-center">
          <p className="text-lg font-semibold">
            {state.score === DEEP_CUTS_MAX_SCORE ? "A perfect day! 🎉" : `You scored ${state.score}/${DEEP_CUTS_MAX_SCORE}`}
          </p>
          <p className="text-muted-foreground text-xs">Five new prompts every day at midnight (IST).</p>
          <Button size="sm" onClick={share}>
            <Share2 className="size-4" />
            Share result
          </Button>
        </div>
      )}
    </div>
  );
}

function PromptCard({
  number,
  prompt,
  locked,
  disabled,
  onPick,
}: {
  number: number;
  prompt: DeepCutsPromptView;
  locked: boolean;
  disabled: boolean;
  onPick: (optionId: string) => void;
}) {
  const answered = !!prompt.pick;
  return (
    <Card className={cn(locked && "opacity-60")}>
      <CardContent className="space-y-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="font-medium">
            <span className="text-muted-foreground mr-2 tabular-nums">{number}.</span>
            {locked ? "Answer the one above to open this prompt." : prompt.question}
          </p>
          {prompt.pick && (
            <span className={cn("shrink-0 rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums", TIER_STYLE[prompt.pick.tier])}>
              +{prompt.pick.points}
            </span>
          )}
        </div>

        {!locked && (
          <div className="grid gap-2 sm:grid-cols-2">
            {prompt.options.map((option) => {
              const picked = prompt.pick?.optionId === option.id;
              const tier = option.tier;
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={answered || disabled}
                  onClick={() => onPick(option.id)}
                  aria-pressed={picked}
                  className={cn(
                    "flex min-h-11 items-center justify-between gap-2 rounded-md border-2 px-3 py-2 text-left text-sm font-medium transition-colors",
                    !answered && "hover:bg-muted disabled:opacity-60",
                    answered && tier !== null && (picked ? TIER_STYLE[tier] : TIER_OUTLINE[tier]),
                  )}
                >
                  <span>{option.label}</span>
                  {answered && tier !== null && tier > 0 && (
                    <span className="shrink-0 text-xs font-semibold tabular-nums">
                      {DEEP_CUTS_TIER_LABELS[tier]} · {DEEP_CUTS_POINTS[tier]}
                    </span>
                  )}
                  {answered && picked && tier === 0 && <span className="shrink-0 text-xs font-semibold">Your pick · 0</span>}
                </button>
              );
            })}
          </div>
        )}

        {prompt.fact && <p className="text-muted-foreground text-sm">{prompt.fact}</p>}
      </CardContent>
    </Card>
  );
}
