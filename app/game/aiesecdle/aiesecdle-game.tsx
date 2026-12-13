"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Delete, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { submitAiesecdleGuess } from "@/lib/actions/games";
import { AIESECDLE_MAX_GUESSES, shareText, type LetterState } from "@/lib/games/aiesecdle";
import type { AiesecdleState } from "@/lib/games/aiesecdle-server";
import { cn } from "@/lib/utils";

const ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
const RANK: Record<LetterState, number> = { absent: 0, present: 1, correct: 2 };

const TILE: Record<LetterState | "typed" | "empty", string> = {
  correct: "border-[#0F9D58] bg-[#0F9D58] text-white",
  present: "border-[#F4B400] bg-[#F4B400] text-white",
  absent: "border-muted-foreground/40 bg-muted-foreground/40 text-white",
  typed: "border-foreground/60",
  empty: "border-border",
};

export function AiesecdleGame({ initial }: { initial: AiesecdleState }) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [current, setCurrent] = useState("");
  const [shake, setShake] = useState(false);
  const [pending, startTransition] = useTransition();
  const done = state.finished;

  // Best known state of each letter, for the keyboard colours.
  const letterStates = new Map<string, LetterState>();
  for (const g of state.guesses)
    g.word.split("").forEach((ch, i) => {
      const prev = letterStates.get(ch);
      if (!prev || RANK[g.states[i]] > RANK[prev]) letterStates.set(ch, g.states[i]);
    });

  const submit = useCallback(() => {
    if (done || pending) return;
    if (current.length !== state.length) {
      setShake(true);
      setTimeout(() => setShake(false), 500);
      toast.error(`Guess a ${state.length}-letter word`);
      return;
    }
    startTransition(async () => {
      try {
        const next = await submitAiesecdleGuess(state.puzzleDate, current);
        setState(next);
        setCurrent("");
        if (next.finished) {
          if (next.solved) toast.success(["Genius!", "Magnificent!", "Impressive!", "Splendid!", "Great!", "Phew!"][next.guesses.length - 1]);
          router.refresh();
        }
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't submit that guess");
      }
    });
  }, [current, done, pending, router, state.length, state.puzzleDate]);

  const press = useCallback(
    (key: string) => {
      if (done || pending) return;
      if (key === "ENTER") submit();
      else if (key === "BACK") setCurrent((c) => c.slice(0, -1));
      else if (/^[A-Z]$/.test(key)) setCurrent((c) => (c.length < state.length ? c + key : c));
    },
    [done, pending, state.length, submit],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (e.key === "Enter") press("ENTER");
      else if (e.key === "Backspace") press("BACK");
      else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toUpperCase());
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press]);

  async function share() {
    const text = shareText(state.puzzleDate, state.guesses, state.solved);
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Result copied — paste it in your team group!");
    } catch {
      toast.error("Couldn't copy to the clipboard");
    }
  }

  const rows = Array.from({ length: AIESECDLE_MAX_GUESSES }, (_, i) => i);
  return (
    <div className="flex flex-col items-center gap-5">
      <div
        className="grid gap-1.5"
        style={{ gridTemplateRows: `repeat(${AIESECDLE_MAX_GUESSES}, minmax(0, 1fr))` }}
        aria-label="Guesses"
      >
        {rows.map((r) => {
          const guess = state.guesses[r];
          const isCurrent = !done && r === state.guesses.length;
          return (
            <div
              key={r}
              className={cn("grid gap-1.5", isCurrent && shake && "animate-[shake_0.4s]")}
              style={{ gridTemplateColumns: `repeat(${state.length}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: state.length }, (_, c) => {
                const letter = guess ? guess.word[c] : isCurrent ? (current[c] ?? "") : "";
                const kind = guess ? guess.states[c] : letter ? "typed" : "empty";
                return (
                  <div
                    key={c}
                    className={cn(
                      "flex size-[min(3.25rem,calc((100vw-5rem)/9))] items-center justify-center border-2 text-[min(1.6rem,6vw)] font-bold uppercase select-none",
                      TILE[kind],
                    )}
                    aria-label={letter ? `${letter} ${guess ? guess.states[c] : ""}`.trim() : "empty"}
                  >
                    {letter}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {done && (
        <div className="space-y-2 text-center">
          <p className="text-lg font-semibold">
            {state.solved ? `Solved in ${state.guesses.length}/${AIESECDLE_MAX_GUESSES}! 🎉` : "Out of guesses"}
          </p>
          {!state.solved && state.answer && (
            <p className="text-muted-foreground text-sm">
              The word was <b className="text-foreground tracking-widest">{state.answer}</b>
            </p>
          )}
          <p className="text-muted-foreground text-xs">A new AIESECdle every day at midnight (IST).</p>
          <Button size="sm" onClick={share}>
            <Share2 className="size-4" />
            Share result
          </Button>
        </div>
      )}

      <div className="w-full max-w-lg space-y-1.5 select-none" aria-label="Keyboard">
        {ROWS.map((row, i) => (
          <div key={row} className="flex justify-center gap-1.5">
            {i === 2 && (
              <KeyButton wide onClick={() => press("ENTER")} disabled={done || pending}>
                Enter
              </KeyButton>
            )}
            {row.split("").map((k) => {
              const st = letterStates.get(k);
              return (
                <KeyButton key={k} onClick={() => press(k)} disabled={done || pending} className={st ? TILE[st] : undefined}>
                  {k}
                </KeyButton>
              );
            })}
            {i === 2 && (
              <KeyButton wide onClick={() => press("BACK")} disabled={done || pending} aria-label="Backspace">
                <Delete className="size-5" />
              </KeyButton>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function KeyButton({
  children,
  wide,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { wide?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "bg-muted hover:bg-muted/70 flex h-12 min-w-0 flex-1 items-center justify-center rounded-md border border-transparent text-sm font-semibold uppercase disabled:opacity-60",
        wide ? "max-w-16 flex-[1.5] text-xs" : "max-w-11",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
