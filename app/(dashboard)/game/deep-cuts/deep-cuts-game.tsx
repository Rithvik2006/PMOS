"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LifeBuoy, Share2 } from "lucide-react";
import { bankDeepCuts, tapDeepCuts } from "@/lib/actions/games";
import {
  DEEP_CUTS_MAX_SCORE,
  DEEP_CUTS_POINTS_PER_PROMPT,
  DEEP_CUTS_SAVES,
  deepCutsNumber,
  deepCutsShareText,
  isClosed,
  type DeepCutsPromptView,
  type DeepCutsState,
} from "@/lib/games/deep-cuts";
import { cn } from "@/lib/utils";

const RIGHT = "border-[#0F9D58] bg-[#0F9D58] text-white";
const RIGHT_OUTLINE = "border-[#0F9D58]";
const WRONG = "border-[#D93025] bg-[#D93025] text-white";
const PARTIAL = "border-[#F4B400] bg-[#F4B400] text-black";

const LABEL = "font-mono text-[11px] tracking-[0.2em] uppercase";
const FRAME = "bg-card border-foreground/80 border-2 shadow-[6px_6px_0_0_var(--color-primary)]";
const ACTION =
  "border-foreground/80 bg-primary text-primary-foreground hover:bg-primary/90 border-2 px-5 py-3 font-mono text-sm font-semibold tracking-[0.2em] uppercase transition-colors disabled:cursor-not-allowed disabled:opacity-50";

// How a closed prompt went, for its progress marker and summary badge.
function outcomeStyle(p: DeepCutsPromptView): string {
  if (p.status === "wiped") return WRONG;
  if (p.status === "complete") return RIGHT;
  return p.found > 0 ? PARTIAL : "border-muted-foreground/50 bg-muted-foreground/50 text-white";
}

function outcomeLabel(p: DeepCutsPromptView): string {
  if (p.status === "wiped") return "Wiped";
  if (p.status === "complete") return "All found";
  return p.found > 0 ? "Banked" : "Passed";
}

// The game board: a start card, then one prompt at a time (board of options
// on one side, the prompt and score on the other), then the day's summary.
// Every tap is checked on the server, which is the only place the answers are.
export function DeepCutsGame({ initial }: { initial: DeepCutsState }) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [pending, startTransition] = useTransition();
  const openIndex = state.prompts.findIndex((p) => p.status === "open");
  // Someone part-way through (or finished) skips the start card.
  const [started, setStarted] = useState(initial.finished || initial.prompts.some((p) => p.found > 0 || isClosed(p.status) || p.options.some((o) => o.tapped)));
  // Which prompt is on the board; null shows the day's summary.
  const [view, setView] = useState<number | null>(openIndex === -1 ? null : openIndex);
  const [showHelp, setShowHelp] = useState(false);
  const number = deepCutsNumber(state.puzzleDate);

  function apply(promptIndex: number, before: DeepCutsState, next: DeepCutsState, tapped: boolean) {
    setState(next);
    const was = before.prompts[promptIndex];
    const now = next.prompts[promptIndex];
    if (now.status === "wiped") toast.error("Wrong, and no saves left — this prompt is wiped.");
    else if (tapped && now.found === was.found) toast.warning(`Wrong — a save caught it. ${next.savesLeft} left.`);
    else if (now.status === "complete") toast.success(`All ${now.total} found! +${now.points}`);
    else if (!tapped) toast.success(now.points > 0 ? `Banked ${now.points} points.` : "Passed.");
    if (next.finished) router.refresh();
  }

  function tap(promptIndex: number, optionId: string) {
    if (pending) return;
    startTransition(async () => {
      try {
        apply(promptIndex, state, await tapDeepCuts(state.puzzleDate, promptIndex, optionId), true);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't save that tap");
      }
    });
  }

  function bank(promptIndex: number) {
    if (pending) return;
    startTransition(async () => {
      try {
        apply(promptIndex, state, await bankDeepCuts(state.puzzleDate, promptIndex), false);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't bank that");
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
          <p className="text-muted-foreground text-sm">Five prompts. Tap what you know. Bank before you slip.</p>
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
            <li>Each prompt shows a board of answers. Several are right; the prompt tells you how many.</li>
            <li>Tap the ones you know. Each right answer is worth more than the last, up to {DEEP_CUTS_POINTS_PER_PROMPT} points a prompt.</li>
            <li>Bank at any time to keep what the prompt has earned and move on.</li>
            <li>
              A wrong tap uses one of your {DEEP_CUTS_SAVES} saves for the day. With no saves left, a wrong tap wipes that
              prompt&apos;s points.
            </li>
            <li>Everyone gets the same five prompts; new ones arrive at midnight (IST).</li>
          </ul>
        )}
      </div>
    );
  }

  const prompt = view === null ? null : state.prompts[view];
  const closed = !!prompt && isClosed(prompt.status);
  const isLast = view !== null && view === state.prompts.length - 1;

  return (
    <div className={cn(FRAME, "grid lg:grid-cols-[minmax(0,1fr)_20rem]")}>
      {/* Side panel: score, saves, progress, the prompt, the action. First on phones. */}
      <div className="border-foreground/80 flex flex-col border-b-2 lg:order-2 lg:border-b-0 lg:border-l-2">
        <div className="border-foreground/80 flex items-end justify-between gap-3 border-b-2 px-4 py-3">
          <div>
            <p className={cn(LABEL, "text-muted-foreground")}>Score</p>
            <p className="font-mono text-2xl leading-none font-bold tabular-nums" aria-label="Score">
              {state.score}
              <span className="text-muted-foreground text-xs font-normal"> / {DEEP_CUTS_MAX_SCORE}</span>
            </p>
          </div>
          {!state.legacy && (
            <div className="space-y-1.5 text-right">
              <div className="flex items-center justify-end gap-1" aria-label={`${state.savesLeft} of ${DEEP_CUTS_SAVES} saves left`}>
                <span className={cn(LABEL, "text-muted-foreground mr-1")}>Saves</span>
                {Array.from({ length: DEEP_CUTS_SAVES }, (_, i) => (
                  <LifeBuoy key={i} className={cn("size-4", i < state.savesLeft ? "text-primary" : "text-muted-foreground/30")} />
                ))}
              </div>
              <div className="flex justify-end gap-1" aria-label="Progress">
                {state.prompts.map((p, i) => (
                  <button
                    key={p.id}
                    type="button"
                    // Closed prompts can be looked back at; the rest open in order.
                    disabled={p.status === "pending"}
                    onClick={() => setView(i)}
                    aria-label={`Prompt ${i + 1}${isClosed(p.status) ? `, ${outcomeLabel(p)}` : ""}`}
                    aria-current={view === i}
                    className={cn(
                      "h-4 w-3 border",
                      isClosed(p.status) ? outcomeStyle(p) : "border-foreground/50",
                      view === i && "ring-foreground ring-1 ring-offset-1",
                    )}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {prompt && view !== null ? (
          <>
            <div className="flex-1 space-y-3 px-4 py-5">
              <p className={cn(LABEL, "text-primary")}>
                Prompt {view + 1} of {state.prompts.length}
              </p>
              <p className="font-mono text-xl leading-snug font-semibold">{prompt.question}</p>
              <p className={cn(LABEL, "text-muted-foreground")} aria-label="Found">
                {prompt.found} of {prompt.total} found
              </p>
              {closed ? (
                <div className="space-y-2 pt-2">
                  <p className={cn("inline-block border px-2 py-1 font-mono text-xs font-semibold tracking-wider uppercase", outcomeStyle(prompt))}>
                    {outcomeLabel(prompt)} · +{prompt.points}
                  </p>
                  <p className="text-muted-foreground text-sm">{prompt.fact}</p>
                </div>
              ) : (
                <p className="text-sm">
                  Next right answer: <b className="tabular-nums">+{prompt.nextWorth}</b>
                  {state.savesLeft === 0 && <span className="text-destructive block">No saves left: a wrong tap wipes this prompt.</span>}
                </p>
              )}
            </div>
            <div className="border-foreground/80 flex items-center justify-between gap-3 border-t-2 px-4 py-3">
              <p className={cn(LABEL, "text-muted-foreground")}>{closed ? "Closed" : "Tap what you know"}</p>
              {closed ? (
                <button type="button" className={ACTION} onClick={() => setView(isLast || openIndex === -1 ? null : view + 1)}>
                  {isLast || openIndex === -1 ? "See result" : "Next prompt"}
                </button>
              ) : (
                <button type="button" className={ACTION} disabled={pending} onClick={() => bank(view)}>
                  {prompt.points > 0 ? `Bank ${prompt.points} pts` : "Pass"}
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

      {/* The board: this prompt's options, or the day's summary. */}
      <div className="bg-muted/40 p-4 sm:p-6 lg:order-1">
        {prompt && view !== null ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {prompt.options.map((option) => (
              <button
                key={option.id}
                type="button"
                disabled={closed || pending || !!option.tapped}
                onClick={() => tap(view, option.id)}
                aria-pressed={!!option.tapped}
                className={cn(
                  "bg-card flex min-h-16 items-center justify-between gap-2 border-2 px-4 py-3 text-left text-sm font-medium transition-colors",
                  !option.tapped && !closed && "border-foreground/30 hover:border-foreground/70 disabled:opacity-60",
                  option.tapped === "right" && RIGHT,
                  option.tapped === "wrong" && WRONG,
                  // Once closed, the right answers that were left untapped.
                  closed && !option.tapped && (option.isAnswer ? RIGHT_OUTLINE : "border-border text-muted-foreground"),
                )}
              >
                <span>{option.label}</span>
                {option.tapped && (
                  <span className="shrink-0 font-mono text-[11px] font-semibold tracking-wider uppercase">
                    {option.tapped === "right" ? "Right" : "Wrong"}
                  </span>
                )}
                {closed && !option.tapped && option.isAnswer && (
                  <span className="shrink-0 font-mono text-[11px] font-semibold tracking-wider uppercase">Missed</span>
                )}
              </button>
            ))}
          </div>
        ) : state.legacy ? (
          <p className="text-muted-foreground text-sm">
            You played today before Deep Cuts changed its rules, so only your total is shown. Tomorrow&apos;s five use the new
            rules: tap every right answer you know, and bank before a wrong tap.
          </p>
        ) : (
          <ol className="space-y-3">
            {state.prompts.map((p, i) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setView(i)}
                  className="bg-card border-foreground/30 hover:border-foreground/70 flex w-full items-center justify-between gap-3 border-2 px-4 py-3 text-left transition-colors"
                >
                  <span className="min-w-0">
                    <span className={cn(LABEL, "text-muted-foreground block")}>Prompt {i + 1}</span>
                    <span className="block text-sm">{p.question}</span>
                    <span className="block text-sm font-semibold">
                      {p.found} of {p.total} found · {outcomeLabel(p)}
                    </span>
                  </span>
                  <span className={cn("shrink-0 border px-2 py-1 font-mono text-xs font-semibold tabular-nums", outcomeStyle(p))}>+{p.points}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
