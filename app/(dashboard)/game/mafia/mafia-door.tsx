"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { joinMafiaTable, openMafiaTable } from "@/lib/actions/mafia";
import { MAFIA_CODE_LENGTH, mafiaTablePath, normalizeMafiaCode } from "@/lib/games/mafia";
import { cn } from "@/lib/utils";

const LABEL = "font-mono text-[11px] tracking-[0.2em] uppercase";
const ACTION =
  "border-foreground/80 bg-primary text-primary-foreground hover:bg-primary/90 border-2 px-5 py-3 font-mono text-sm font-semibold tracking-[0.2em] uppercase transition-colors disabled:cursor-not-allowed disabled:opacity-50";

// The way in: open a new table, or join one with its code.
export function MafiaDoor() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [pending, startTransition] = useTransition();

  function open() {
    startTransition(async () => {
      try {
        const { code: opened } = await openMafiaTable();
        router.push(mafiaTablePath(opened));
      } catch {
        toast.error("Couldn't open a table — try again.");
      }
    });
  }

  function join(e: React.FormEvent) {
    e.preventDefault();
    const clean = normalizeMafiaCode(code);
    if (!clean) {
      toast.error(`A table code is ${MAFIA_CODE_LENGTH} letters and digits.`);
      return;
    }
    startTransition(async () => {
      try {
        const result = await joinMafiaTable(clean);
        if (!result.ok) toast.error(result.error);
        else router.push(mafiaTablePath(clean));
      } catch {
        toast.error("Couldn't join that table — try again.");
      }
    });
  }

  return (
    <div className="bg-card border-foreground/80 grid border-2 shadow-[6px_6px_0_0_var(--color-primary)] sm:grid-cols-2">
      <div className="border-foreground/80 flex flex-col items-start gap-4 border-b-2 p-6 sm:border-r-2 sm:border-b-0">
        <p className={cn(LABEL, "text-primary")}>Host</p>
        <p className="font-mono text-2xl leading-tight font-bold tracking-wider uppercase">Open a table</p>
        <p className="text-muted-foreground text-sm">You get a code to share. You deal the cards once everyone is in.</p>
        <button type="button" className={cn(ACTION, "mt-auto")} disabled={pending} onClick={open}>
          Open a table
        </button>
      </div>
      <form className="flex flex-col items-start gap-4 p-6" onSubmit={join}>
        <p className={cn(LABEL, "text-primary")}>Player</p>
        <p className="font-mono text-2xl leading-tight font-bold tracking-wider uppercase">Take a seat</p>
        <label className="w-full space-y-1.5">
          <span className="text-muted-foreground text-sm">Enter the code your host shared.</span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={MAFIA_CODE_LENGTH}
            autoComplete="off"
            spellCheck={false}
            aria-label="Table code"
            placeholder="CODE"
            className="border-foreground/80 bg-background block w-full border-2 px-3 py-2 font-mono text-xl font-bold tracking-[0.4em] uppercase outline-none focus-visible:ring-2"
          />
        </label>
        <button type="submit" className={cn(ACTION, "mt-auto")} disabled={pending || code.trim().length === 0}>
          Join
        </button>
      </form>
    </div>
  );
}
