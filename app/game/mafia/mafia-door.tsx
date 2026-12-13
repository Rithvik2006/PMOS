"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { joinMafiaTable, openMafiaTable } from "@/lib/actions/mafia";
import { MAFIA_CODE_LENGTH, MAFIA_DEFAULT_CAPACITY, MAFIA_MAX_PLAYERS, mafiaTablePath, normalizeMafiaCode, type MafiaCapacity } from "@/lib/games/mafia";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LABEL = "font-mono text-[11px] tracking-[0.2em] uppercase";
const ACTION =
  "border-foreground/80 bg-primary text-primary-foreground hover:bg-primary/90 border-2 px-5 py-3 font-mono text-sm font-semibold tracking-[0.2em] uppercase transition-colors disabled:cursor-not-allowed disabled:opacity-50";

// The way in: open a new table, or join one with its code.
export function MafiaDoor({ rooms }: { rooms: { code: string; playerCount: number; capacity: MafiaCapacity }[] | null }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [capacity, setCapacity] = useState<MafiaCapacity>(MAFIA_DEFAULT_CAPACITY);
  const [pending, startTransition] = useTransition();

  function open() {
    startTransition(async () => {
      try {
        const { code: opened } = await openMafiaTable(capacity);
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
    joinRoom(clean);
  }

  function joinRoom(clean: string) {
    startTransition(async () => {
      try {
        const result = await joinMafiaTable(clean);
        if (!result.ok) {
          toast.error(result.error);
          router.refresh();
        } else router.push(mafiaTablePath(clean));
      } catch {
        toast.error("Couldn't join that table — try again.");
      }
    });
  }

  return (
    <>
    <div className="bg-card border-foreground/80 grid border-2 shadow-[6px_6px_0_0_var(--color-primary)] sm:grid-cols-2">
      <div className="border-foreground/80 flex flex-col items-start gap-4 border-b-2 p-6 sm:border-r-2 sm:border-b-0">
        <p className={cn(LABEL, "text-primary")}>Host</p>
        <p className="font-mono text-2xl leading-tight font-bold tracking-wider uppercase">Open a table</p>
        <p className="text-muted-foreground text-sm">You get a code to share. You deal the cards once everyone is in.</p>
        <label className="w-full space-y-1.5">
          <span className="text-muted-foreground text-sm">Table size</span>
          <select
            className="border-foreground/80 bg-background block w-full border-2 px-3 py-2 font-mono text-sm focus-visible:ring-2"
            value={capacity}
            disabled={pending}
            onChange={(e) => setCapacity(Number(e.target.value) === MAFIA_MAX_PLAYERS ? MAFIA_MAX_PLAYERS : MAFIA_DEFAULT_CAPACITY)}
          >
            <option value={MAFIA_DEFAULT_CAPACITY}>Up to {MAFIA_DEFAULT_CAPACITY} players</option>
            <option value={MAFIA_MAX_PLAYERS}>Up to {MAFIA_MAX_PLAYERS} players</option>
          </select>
        </label>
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
    <section className="bg-card space-y-3 rounded-lg border p-4" aria-labelledby="open-mafia-rooms">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="open-mafia-rooms" className="font-semibold">Open rooms</h2>
        <Button variant="outline" size="sm" disabled={pending} onClick={() => startTransition(() => router.refresh())}>Refresh</Button>
      </div>
      {rooms === null ? <p className="text-muted-foreground text-sm">Couldn&apos;t load rooms. Select Refresh to try again.</p>
        : rooms.length === 0 ? <p className="text-muted-foreground text-sm">No rooms are waiting for players.</p>
        : <ul className="divide-y">
          {rooms.map((room) => {
            const full = room.playerCount >= room.capacity;
            return (
              <li key={room.code} className="flex items-center justify-between gap-3 py-2">
                <div>
                  <p className="font-mono font-semibold tracking-wider">{room.code}</p>
                  <p className="text-muted-foreground text-sm">{room.playerCount} / {room.capacity} seats</p>
                </div>
                <Button size="sm" disabled={pending || full} onClick={() => joinRoom(room.code)}
                  aria-label={full ? `Room ${room.code} is full` : `Join room ${room.code}`}>
                  {full ? "Full" : "Join"}
                </Button>
              </li>
            );
          })}
        </ul>}
    </section>
    </>
  );
}
