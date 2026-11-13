"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Share2 } from "lucide-react";
import { submitDeepCutsPick } from "@/lib/actions/games";
import {
  DEEP_CUTS_MAX_SCORE,
  DEEP_CUTS_POINTS,
  DEEP_CUTS_TIER_LABELS,
  deepCutsNumber,
  deepCutsShareText,
  type DeepCutsState,
  type DeepCutsTier,
} from "@/lib/games/deep-cuts";
import { cn } from "@/lib/utils";

// Tier colours, matching the squares in the shared result.
const TIER_STYLE: Record<DeepCutsTier, string> = {
  0: "border-muted-foreground/50 bg-muted-foreground/50 text-white",
  1: "border-[#0F9D58] bg-[#0F9D58] text-white",
  2: "border-[#1A73E8] bg-[#1A73E8] text-white",
  3: "border-[#8E24AA] bg-[#8E24AA] text-white",
};
const TIER_OUTLINE: Record<DeepCutsTier, string> = {
  0: "border-border text-muted-foreground",
  1: "border-[#0F9D58]",
  2: "border-[#1A73E8]",
  3: "border-[#8E24AA]",
};

const LABEL = "font-mono text-[11px] tracking-[0.2em] uppercase";
const FRAME = "bg-card border-foreground/80 border-2 shadow-[6px_6px_0_0_var(--color-primary)]";
const ACTION =
  "border-foreground/80 bg-primary text-primary-foreground hover:bg-primary/90 border-2 px-5 py-3 font-mono text-sm font-semibold tracking-[0.2em] uppercase transition-colors disabled:cursor-not-allowed disabled:opacity-50";

// The game board: a start card, then one prompt at a time (board of answers
// on one side, the prompt and score on the other), then the day's summary.
// You select an answer and lock it in; nothing is sent until you lock in.
export function DeepCutsGame({ initial }: { initial: DeepCutsState }) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [pending, startTransition] = useTransition();
  const firstOpen = state.prompts.findIndex((p) => !p.pick);
  // Someone part-way through (or finished) skips the start card.
  const [started, setStarted] = useState(initial.prompts.some((p) => p.pick));
  // Which prompt is on the board; null shows the day's summary.
  const [view, setView] = useState<number | null>(firstOpen === -1 ? null : firstOpen);
  const [selected, setSelected] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const number = deepCutsNumber(state.puzzleDate);

  function goTo(index: number | null) {
    setSelected(null);
    setView(index);
  }

  function lockIn(promptIndex: number) {
    if (pending || !selected) return;
    startTransition(async () => {
      try {
        const next = await submitDeepCutsPick(state.puzzleDate, promptIndex, selected);
        setState(next);
        setSelected(null);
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

  if (!started) {
    return (
      <div className={cn(FRAME, "flex flex-col items-center gap-6 px-6 py-12 text-center")}>
        <p className={cn(LABEL, "text-muted-foreground")}>
          No. {number} · {new Date(`${state.puzzleDate}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" })}
        </p>
        <div className="space-y-3">
          <p className="font-mono text-4xl font-bold tracking-[0.15em] uppercase sm:text-5xl">Deep Cuts</p>
          <p className={cn(LABEL, "text-primary flex items-center justify-center gap-3")}>
            <span className="bg-primary h-px w-10" />
            The daily five
            <span className="bg-primary h-px w-10" />
          </p>
          <p className="text-muted-foreground text-sm">Five prompts. Pick an answer. Deeper cuts score more.</p>
        </div>
        <div className="flex w-full max-w-sm flex-col gap-3">
          <button type="button" className={ACTION} onClick={() => setStarted(true)}>
            Play today&apos;s five
          </button>
          <button
            type="button"
            className={cn(LABEL, "text-muted-foreground hover:text-foreground py-1")}
            aria-expanded={showHelp}
            onClick={() => setShowHelp((v) => !v)}
          >
            How to play
          </button>
        </div>
        {showHelp && (
          <ul className="text-muted-foreground max-w-md space-y-1.5 text-left text-sm">
            <li>Each prompt has several right answers hidden among the wrong ones.</li>
            <li>Select one and lock it in. You can&apos;t change it afterwards.</li>
            <li>
              A well-known answer scores {DEEP_CUTS_POINTS[1]}, a lesser-known one {DEEP_CUTS_POINTS[2]} and a deep cut{" "}
              {DEEP_CUTS_POINTS[3]}. A wrong pick scores 0.
            </li>
            <li>Everyone gets the same five prompts; new ones arrive at midnight (IST).</li>
          </ul>
        )}
      </div>
    );
  }

  const prompt = view === null ? null : state.prompts[view];
  const answered = !!prompt?.pick;
  const isLast = view !== null && view === state.prompts.length - 1;

  return (
    <div className={cn(FRAME, "grid lg:grid-cols-[minmax(0,1fr)_20rem]")}>
      {/* Side panel: score, progress, the prompt, the action. First on phones. */}
      <div className="border-foreground/80 flex flex-col border-b-2 lg:order-2 lg:border-b-0 lg:border-l-2">
        <div className="border-foreground/80 flex items-end justify-between gap-3 border-b-2 px-4 py-3">
          <div>
            <p className={cn(LABEL, "text-muted-foreground")}>Score</p>
            <p className="font-mono text-2xl leading-none font-bold tabular-nums" aria-label="Score">
              {state.score}
              <span className="text-muted-foreground text-xs font-normal"> / {DEEP_CUTS_MAX_SCORE}</span>
            </p>
          </div>
          <div className="space-y-1.5 text-right">
            <p className={cn(LABEL, "text-muted-foreground")}>No. {number}</p>
            <div className="flex justify-end gap-1" aria-label="Progress">
              {state.prompts.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  // Answered prompts can be looked back at; the rest open in order.
                  disabled={!p.pick && i !== firstOpen}
                  onClick={() => goTo(i)}
                  aria-label={`Prompt ${i + 1}${p.pick ? `, ${DEEP_CUTS_TIER_LABELS[p.pick.tier]}` : ""}`}
                  aria-current={view === i}
                  className={cn(
                    "h-4 w-3 border",
                    p.pick ? TIER_STYLE[p.pick.tier] : "border-foreground/50",
                    view === i && "ring-foreground ring-1 ring-offset-1",
                  )}
                />
              ))}
            </div>
          </div>
        </div>

        {prompt && view !== null ? (
          <>
            <div className="flex-1 space-y-3 px-4 py-5">
              <p className={cn(LABEL, "text-primary")}>
                Prompt {view + 1} of {state.prompts.length}
              </p>
              <p className="font-mono text-xl leading-snug font-semibold">{prompt.question}</p>
              {prompt.pick && (
                <div className="space-y-2 pt-2">
                  <p className={cn("inline-block border px-2 py-1 font-mono text-xs font-semibold tracking-wider uppercase", TIER_STYLE[prompt.pick.tier])}>
                    {DEEP_CUTS_TIER_LABELS[prompt.pick.tier]} · +{prompt.pick.points}
                  </p>
                  <p className="text-muted-foreground text-sm">{prompt.fact}</p>
                </div>
              )}
            </div>
            <div className="border-foreground/80 flex items-center justify-between gap-3 border-t-2 px-4 py-3">
              <p className={cn(LABEL, "text-muted-foreground")}>
                {answered ? "Locked in" : selected ? "Ready?" : "Select an answer"}
              </p>
              {answered ? (
                <button type="button" className={ACTION} onClick={() => goTo(isLast || firstOpen === -1 ? null : view + 1)}>
                  {isLast || firstOpen === -1 ? "See result" : "Next prompt"}
                </button>
              ) : (
                <button type="button" className={ACTION} disabled={!selected || pending} onClick={() => lockIn(view)}>
                  {pending ? "Locking..." : "Lock in"}
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col justify-between gap-4 px-4 py-5">
            <div className="space-y-2">
              <p className={cn(LABEL, "text-primary")}>Today&apos;s result</p>
              <p className="font-mono text-xl leading-snug font-semibold">
                {state.score === DEEP_CUTS_MAX_SCORE ? "A perfect day! 🎉" : `You scored ${state.score}/${DEEP_CUTS_MAX_SCORE}`}
              </p>
              <p className="text-muted-foreground text-sm">Five new prompts every day at midnight (IST).</p>
            </div>
            <button type="button" className={cn(ACTION, "flex items-center justify-center gap-2")} onClick={share}>
              <Share2 className="size-4" />
              Share result
            </button>
          </div>
        )}
      </div>

      {/* The board: this prompt's answers, or the day's summary. */}
      <div className="bg-muted/40 p-4 sm:p-6 lg:order-1">
        {prompt && view !== null ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {prompt.options.map((option) => {
              const picked = prompt.pick?.optionId === option.id;
              const tier = option.tier;
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={answered || pending}
                  onClick={() => setSelected(option.id)}
                  aria-pressed={answered ? picked : selected === option.id}
                  className={cn(
                    "bg-card flex min-h-16 items-center justify-between gap-2 border-2 px-4 py-3 text-left text-sm font-medium transition-colors",
                    !answered && "border-foreground/30 hover:border-foreground/70 disabled:opacity-60",
                    !answered && selected === option.id && "border-primary bg-primary/10 hover:border-primary",
                    answered && tier !== null && (picked ? TIER_STYLE[tier] : TIER_OUTLINE[tier]),
                  )}
                >
                  <span>{option.label}</span>
                  {answered && tier !== null && tier > 0 && (
                    <span className="shrink-0 font-mono text-[11px] font-semibold tracking-wider uppercase tabular-nums">
                      {DEEP_CUTS_TIER_LABELS[tier]} · {DEEP_CUTS_POINTS[tier]}
                    </span>
                  )}
                  {answered && picked && tier === 0 && (
                    <span className="shrink-0 font-mono text-[11px] font-semibold tracking-wider uppercase">Your pick · 0</span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <ol className="space-y-3">
            {state.prompts.map((p, i) => {
              const pickedOption = p.options.find((o) => o.id === p.pick?.optionId);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => goTo(i)}
                    className="bg-card border-foreground/30 hover:border-foreground/70 flex w-full items-center justify-between gap-3 border-2 px-4 py-3 text-left transition-colors"
                  >
                    <span className="min-w-0">
                      <span className={cn(LABEL, "text-muted-foreground block")}>Prompt {i + 1}</span>
                      <span className="block text-sm">{p.question}</span>
                      <span className="block text-sm font-semibold">{pickedOption?.label}</span>
                    </span>
                    {p.pick && (
                      <span className={cn("shrink-0 border px-2 py-1 font-mono text-xs font-semibold tabular-nums", TIER_STYLE[p.pick.tier])}>
                        +{p.pick.points}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
