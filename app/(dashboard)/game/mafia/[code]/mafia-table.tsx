"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Copy, Crown, Eye, EyeOff, Ghost, Moon, Send, Sun } from "lucide-react";
import {
  joinMafiaTable,
  leaveMafia,
  mafiaCallTheVote,
  mafiaCastVote,
  mafiaEndGame,
  mafiaNightPick,
  mafiaPlayAgain,
  mafiaReadyToVote,
  mafiaSend,
  startMafiaGame,
} from "@/lib/actions/mafia";
import {
  MAFIA_CHAT_MAX,
  MAFIA_MAX_PLAYERS,
  MAFIA_MIN_PLAYERS,
  MAFIA_ROLES,
  MAFIA_SKIP,
  mafiaRoleSummary,
  mafiaTablePath,
  type MafiaChannel,
  type MafiaPlayerView,
  type MafiaResult,
  type MafiaRole,
  type MafiaView,
} from "@/lib/games/mafia";
import { cn } from "@/lib/utils";

const LABEL = "font-mono text-[11px] tracking-[0.2em] uppercase";
const FRAME = "bg-card text-card-foreground border-foreground/80 border-2 shadow-[6px_6px_0_0_var(--color-primary)]";
const RULE = "border-foreground/80";
const ACTION =
  "border-foreground/80 bg-primary text-primary-foreground hover:bg-primary/90 border-2 px-4 py-2.5 font-mono text-sm font-semibold tracking-[0.15em] uppercase transition-colors disabled:cursor-not-allowed disabled:opacity-50";
const QUIET =
  "border-foreground/80 hover:bg-muted border-2 px-4 py-2.5 font-mono text-sm font-semibold tracking-[0.15em] uppercase transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const ROLE_STYLE: Record<MafiaRole, string> = {
  mafia: "border-[#D93025] bg-[#D93025] text-white",
  detective: "border-[#1A73E8] bg-[#1A73E8] text-white",
  doctor: "border-[#0F9D58] bg-[#0F9D58] text-white",
  jester: "border-[#F4B400] bg-[#F4B400] text-black",
  villager: "border-foreground/60 bg-muted text-foreground",
};

const CHANNEL_LABEL: Record<MafiaChannel, string> = { table: "Table", mafia: "Mafia only", ghost: "Ghosts" };
const POLL_MS = 1500;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

// A Mafia table: the lobby, then nights, days and votes, then the result.
// The server sends only this player's view of the game and is asked again
// every moment or so, which is how everyone stays in step.
export function MafiaTable({ initial }: { initial: MafiaView }) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [pending, startTransition] = useTransition();
  // Chat has its own, so sending a message never holds up a pick or a vote.
  const [sending, startSending] = useTransition();
  const [gone, setGone] = useState(false);
  // The server's clock, ticking; null until the page is live in the browser.
  const [serverNow, setServerNow] = useState<number | null>(null);
  const [selected, setSelected] = useState<{ key: string; id: string } | null>(null);
  const [cardShown, setCardShown] = useState(false);
  const [channel, setChannel] = useState<MafiaChannel>("table");
  const [draft, setDraft] = useState("");
  const revRef = useRef(initial.rev);
  const skewRef = useRef(0);
  const chatEnd = useRef<HTMLDivElement>(null);
  const code = view.code;

  function accept(next: MafiaView) {
    // Answers can arrive out of order; never step back to an older one.
    if (next.rev < revRef.current) return;
    revRef.current = next.rev;
    skewRef.current = next.now - Date.now();
    setView(next);
  }

  useEffect(() => {
    let stopped = false;
    async function poll() {
      try {
        const res = await fetch(`${mafiaTablePath(code)}/state`, { cache: "no-store" });
        if (stopped) return;
        if (res.status === 404) setGone(true);
        else if (res.ok) accept((await res.json()) as MafiaView);
      } catch {
        // Offline for a moment; the next poll catches up.
      }
    }
    void poll();
    const polling = setInterval(poll, POLL_MS);
    const ticking = setInterval(() => setServerNow(Date.now() + skewRef.current), 500);
    return () => {
      stopped = true;
      clearInterval(polling);
      clearInterval(ticking);
    };
  }, [code]);

  const lastChatId = view.chat.at(-1)?.id;
  useEffect(() => {
    chatEnd.current?.scrollIntoView({ block: "nearest" });
  }, [lastChatId]);

  function run(action: () => Promise<MafiaResult>, done?: string) {
    if (pending) return;
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) toast.error(result.error);
        else {
          accept(result.view);
          if (done) toast.success(done);
        }
      } catch {
        toast.error("That didn't go through — try again.");
      }
    });
  }

  function leave() {
    startTransition(async () => {
      try {
        const result = await leaveMafia(code);
        if (!result.ok) toast.error(result.error ?? "Couldn't leave the table.");
        else router.push("/game/mafia");
      } catch {
        toast.error("Couldn't leave the table — try again.");
      }
    });
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${mafiaTablePath(code)}`);
      toast.success("Invite link copied.");
    } catch {
      toast.error(`Couldn't copy. Share the code ${code} instead.`);
    }
  }

  if (gone) {
    return (
      <div className={cn(FRAME, "space-y-4 p-6")}>
        <p className="font-mono text-lg font-semibold">This table has closed.</p>
        <button type="button" className={ACTION} onClick={() => router.push("/game/mafia")}>
          Back to Mafia
        </button>
      </div>
    );
  }

  const { phase, players, you, night } = view;
  const isHost = view.hostId === view.youId;
  const alive = players.filter((p) => p.alive);
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? "someone";
  const remaining = view.phaseEndsAt !== null && serverNow !== null ? Math.max(0, view.phaseEndsAt - serverNow) : null;
  const lastEvent = view.events.at(-1);
  const checkOf = new Map(view.checks.map((c) => [c.targetId, c.mafia]));

  // Who can be tapped right now, and what tapping them is for.
  const phaseKey = `${phase}-${view.round}`;
  const voting = phase === "vote" && !!you?.alive && !view.yourVote;
  const pickable: string[] =
    phase === "night" && night?.action && night.canChange
      ? night.targets
      : voting
        ? alive.filter((p) => p.id !== view.youId).map((p) => p.id)
        : [];
  const picked = selected?.key === phaseKey && pickable.includes(selected.id) ? selected.id : null;
  const verb = phase === "vote" ? "Vote out" : night?.action === "kill" ? "Remove" : night?.action === "save" ? "Protect" : "Investigate";

  // A night pick that has already reached the server.
  const pickSaved = phase === "night" && !!picked && night?.target === picked;

  // The seat stays marked while the pick is on its way, so the tap feels
  // answered even on a slow connection.
  function confirmPick() {
    if (!picked) return;
    if (phase === "vote") run(() => mafiaCastVote(code, picked), `You voted for ${nameOf(picked)}.`);
    else run(() => mafiaNightPick(code, picked));
  }

  function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    const to = view.canWrite.includes(channel) ? channel : view.canWrite[0];
    if (!text || !to) return;
    setDraft("");
    startSending(async () => {
      try {
        const result = await mafiaSend(code, to, text);
        if (result.ok) accept(result.view);
        else toast.error(result.error);
      } catch {
        toast.error("That message didn't send — try again.");
      }
    });
  }

  // The line the table reads first: what is happening and what to do.
  let headline = "";
  let detail = "";
  if (phase === "lobby") {
    headline = view.joined ? "Waiting for everyone to sit down." : "A table is waiting for you.";
    detail =
      players.length < MAFIA_MIN_PLAYERS
        ? `${players.length} at the table. ${MAFIA_MIN_PLAYERS - players.length} more needed to start.`
        : `${players.length} at the table: ${mafiaRoleSummary(players.length)}.`;
  } else if (phase === "night") {
    if (!you) headline = "Night. A game is under way.";
    else if (!you.alive) [headline, detail] = ["You're a ghost.", "Watch the night unfold. The living can't hear you."];
    else if (night?.action === "kill") [headline, detail] = ["Mafia, choose who goes tonight.", "Agree in the Mafia chat. If you split, one of your picks is chosen at random."];
    else if (night?.action === "save")
      [headline, detail] = ["Doctor, choose who to protect.", night.target ? `You're protecting ${nameOf(night.target)}. You can still change your mind.` : "You may protect yourself, but not the same player two nights running."];
    else if (night?.action === "check") {
      headline = "Detective, choose who to investigate.";
      detail = night.target ? `${nameOf(night.target)} is ${checkOf.get(night.target) ? "" : "not "}Mafia. Keep it to yourself until morning.` : "You'll learn at once whether they're Mafia.";
    } else [headline, detail] = ["Eyes closed. The town is asleep.", "The Mafia, the Doctor and the Detective are awake. Morning comes soon."];
  } else if (phase === "day") {
    headline = "Discuss. Who do you think is Mafia?";
    detail = lastEvent?.text ?? "";
  } else if (phase === "vote") {
    headline = !you?.alive ? "The town is voting." : view.yourVote ? "Your vote is in." : "Vote. Who goes?";
    detail = `${alive.filter((p) => p.done).length} of ${alive.length} have voted. A tie means nobody goes.`;
  } else {
    headline = view.winner === "town" ? "The town wins." : view.winner === "mafia" ? "The Mafia win." : view.winner === "jester" ? "The Jester wins." : "Game over.";
    detail = lastEvent?.text ?? "";
  }

  const phaseLabel =
    phase === "lobby" ? "Lobby" : phase === "night" ? `Night ${view.round}` : phase === "day" ? `Day ${view.round}` : phase === "vote" ? `Day ${view.round} · Vote` : "Game over";

  return (
    // Night borrows the dark palette whatever theme the rest of TEA is in.
    <div className={cn(phase === "night" && "dark")}>
      <div className={cn(FRAME, "grid lg:grid-cols-[minmax(0,1fr)_21rem]")} data-phase={phase}>
        <div className="flex min-w-0 flex-col">
          <div className={cn(RULE, "flex flex-wrap items-center justify-between gap-3 border-b-2 px-4 py-3")}>
            <p className={cn(LABEL, "text-primary flex items-center gap-2")} aria-label="Phase">
              {phase === "night" ? <Moon className="size-4" /> : phase === "lobby" || phase === "ended" ? null : <Sun className="size-4" />}
              {phaseLabel}
            </p>
            {remaining !== null && (
              <p
                className={cn("font-mono text-2xl leading-none font-bold tabular-nums", remaining <= 10_000 && "text-destructive")}
                aria-label="Time left"
              >
                {clock(remaining)}
              </p>
            )}
            <button type="button" onClick={copyInvite} className={cn(LABEL, "hover:text-primary flex items-center gap-2")} aria-label="Copy invite link">
              Table <b className="text-base tracking-[0.3em]">{code}</b>
              <Copy className="size-3.5" />
            </button>
          </div>

          <div className="space-y-1 px-4 pt-5">
            <p className="font-mono text-xl leading-snug font-semibold" aria-label="Headline">
              {headline}
            </p>
            {detail && (
              <p className="text-muted-foreground text-sm" aria-label="Detail">
                {detail}
              </p>
            )}
          </div>

          <ul className="grid flex-1 grid-cols-2 content-start gap-3 p-4 sm:grid-cols-3 xl:grid-cols-4" aria-label="Players">
            {players.map((p) => (
              <Seat
                key={p.id}
                // Cards of the living (your own, fellow Mafia's, the Detective's
                // findings) stay face down until you choose to look.
                player={p.alive && phase !== "ended" && !cardShown ? { ...p, role: null } : p}
                isYou={p.id === view.youId}
                isHost={p.id === view.hostId}
                check={cardShown || phase === "ended" ? checkOf.get(p.id) : undefined}
                canPick={pickable.includes(p.id)}
                picked={picked === p.id || (phase === "night" && !picked && night?.target === p.id) || (phase === "vote" && view.yourVote === p.id)}
                mafiaPickers={night?.mafiaPicks.filter((m) => m.target === p.id && m.id !== view.youId).map((m) => nameOf(m.id)) ?? []}
                doneLabel={phase === "vote" ? "Voted" : "Ready"}
                onPick={() => setSelected({ key: phaseKey, id: p.id })}
              />
            ))}
          </ul>

          <div className={cn(RULE, "flex flex-wrap items-center gap-3 border-t-2 px-4 py-3")}>
            {phase === "lobby" && !view.joined && (
              <button
                type="button"
                className={ACTION}
                disabled={pending || players.length >= MAFIA_MAX_PLAYERS}
                onClick={() => run(() => joinMafiaTable(code), "You're in.")}
              >
                Take a seat
              </button>
            )}
            {phase === "lobby" && view.joined && isHost && (
              <button
                type="button"
                className={ACTION}
                disabled={pending || players.length < MAFIA_MIN_PLAYERS}
                onClick={() => run(() => startMafiaGame(code))}
              >
                Deal the cards
              </button>
            )}
            {phase === "lobby" && view.joined && !isHost && <p className="text-muted-foreground text-sm">The host deals the cards when everyone is in.</p>}

            {pickable.length > 0 && (
              <button type="button" className={ACTION} disabled={pending || !picked || pickSaved} onClick={confirmPick}>
                {!picked ? "Tap a player" : pickSaved ? `${nameOf(picked)} picked` : pending ? "Sending…" : `${verb} ${nameOf(picked)}`}
              </button>
            )}
            {voting && (
              <button type="button" className={QUIET} disabled={pending} onClick={() => run(() => mafiaCastVote(code, MAFIA_SKIP), "You skipped the vote.")}>
                Skip vote
              </button>
            )}
            {phase === "vote" && view.yourVote && (
              <p className="text-muted-foreground text-sm">You voted {view.yourVote === MAFIA_SKIP ? "to skip" : `for ${nameOf(view.yourVote)}`}.</p>
            )}

            {phase === "day" && you?.alive && (
              <button
                type="button"
                className={ACTION}
                disabled={pending || players.some((p) => p.id === view.youId && p.done)}
                onClick={() => run(() => mafiaReadyToVote(code))}
              >
                Ready to vote ({alive.filter((p) => p.done).length}/{alive.length})
              </button>
            )}
            {phase === "day" && isHost && (
              <button type="button" className={QUIET} disabled={pending} onClick={() => run(() => mafiaCallTheVote(code))}>
                Call the vote now
              </button>
            )}

            {phase === "ended" && isHost && (
              <button type="button" className={ACTION} disabled={pending} onClick={() => run(() => mafiaPlayAgain(code))}>
                Play again
              </button>
            )}
            {(phase === "lobby" || phase === "ended") && view.joined && (
              <button type="button" className={cn(QUIET, "ml-auto")} disabled={pending} onClick={leave}>
                Leave table
              </button>
            )}
            {(phase === "night" || phase === "day" || phase === "vote") && isHost && (
              <button
                type="button"
                className={cn(LABEL, "text-muted-foreground hover:text-destructive ml-auto")}
                disabled={pending}
                onClick={() => {
                  if (window.confirm("End this game for everyone? All cards will be shown.")) run(() => mafiaEndGame(code));
                }}
              >
                End game
              </button>
            )}
          </div>
        </div>

        <div className={cn(RULE, "flex min-w-0 flex-col border-t-2 lg:border-t-0 lg:border-l-2")}>
          {you?.role && (
            <div className={cn(RULE, "space-y-2 border-b-2 px-4 py-3")}>
              <div className="flex items-center justify-between gap-2">
                <p className={cn(LABEL, "text-muted-foreground")}>Your card</p>
                <button
                  type="button"
                  className={cn(LABEL, "hover:text-primary flex items-center gap-1.5")}
                  aria-pressed={cardShown}
                  onClick={() => setCardShown((v) => !v)}
                >
                  {cardShown ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                  {cardShown ? "Hide" : "See my card"}
                </button>
              </div>
              {cardShown ? (
                <div aria-label="Your card">
                  <p className={cn("inline-block border-2 px-2 py-1 font-mono text-sm font-bold tracking-[0.2em] uppercase", ROLE_STYLE[you.role])}>
                    {MAFIA_ROLES[you.role].label}
                  </p>
                  <p className="text-muted-foreground mt-2 text-sm">{MAFIA_ROLES[you.role].blurb}</p>
                  {!you.alive && phase !== "ended" && (
                    <p className="mt-2 flex items-center gap-1.5 text-sm">
                      <Ghost className="size-4" /> You&apos;re out. You can see every card now; don&apos;t tell the living.
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground text-sm">Hidden. Check it when nobody can see your screen.</p>
              )}
            </div>
          )}

          {view.events.length > 0 && (
            <div className={cn(RULE, "border-b-2 px-4 py-3")}>
              <p className={cn(LABEL, "text-muted-foreground mb-2")}>What happened</p>
              <ol className="max-h-44 space-y-2 overflow-y-auto text-sm" aria-label="Events">
                {[...view.events].reverse().map((e) => (
                  <li key={e.id} className={cn(e.tone === "death" && "text-destructive", e.tone === "end" && "font-semibold")}>
                    {e.text}
                    {e.tally && e.tally.length > 0 && (
                      <span className="text-muted-foreground block text-xs">{e.tally.map((t) => `${t.name} ${t.votes}`).join(" · ")}</span>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {view.joined && (
            <div className="flex min-h-56 flex-1 flex-col">
              <p className={cn(LABEL, "text-muted-foreground px-4 pt-3")}>Chat</p>
              <div className="max-h-64 min-h-24 flex-1 space-y-1.5 overflow-y-auto px-4 py-2 text-sm" aria-label="Chat messages">
                {view.chat.length === 0 && <p className="text-muted-foreground">Nothing said yet.</p>}
                {view.chat.map((m) => (
                  <p key={m.id}>
                    {m.channel !== "table" && (
                      <span className={cn(LABEL, "mr-1.5", m.channel === "mafia" ? "text-[#D93025]" : "text-muted-foreground")}>
                        {m.channel === "mafia" ? "Mafia" : "Ghost"}
                      </span>
                    )}
                    <b>{m.from === view.youId ? "You" : m.name}:</b> {m.text}
                  </p>
                ))}
                <div ref={chatEnd} />
              </div>
              {view.canWrite.length === 0 ? (
                <p className={cn(RULE, "text-muted-foreground border-t-2 px-4 py-3 text-sm")}>It&apos;s night. No talking at the table.</p>
              ) : (
                <form className={cn(RULE, "flex items-stretch border-t-2")} onSubmit={send}>
                  {view.canWrite.length > 1 && (
                    <select
                      aria-label="Send to"
                      value={view.canWrite.includes(channel) ? channel : view.canWrite[0]}
                      onChange={(e) => setChannel(e.target.value as MafiaChannel)}
                      className={cn(RULE, "bg-background border-r-2 px-2 text-xs")}
                    >
                      {view.canWrite.map((c) => (
                        <option key={c} value={c}>
                          {CHANNEL_LABEL[c]}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    maxLength={MAFIA_CHAT_MAX}
                    aria-label="Message"
                    placeholder={view.canWrite.length === 1 ? `Message · ${CHANNEL_LABEL[view.canWrite[0]]}` : "Message"}
                    className="bg-background min-w-0 flex-1 px-3 py-2.5 text-sm outline-none"
                  />
                  <button type="submit" aria-label="Send" disabled={sending || !draft.trim()} className="text-primary px-3 disabled:opacity-40">
                    <Send className="size-4" />
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Seat({
  player,
  isYou,
  isHost,
  check,
  canPick,
  picked,
  mafiaPickers,
  doneLabel,
  onPick,
}: {
  player: MafiaPlayerView;
  isYou: boolean;
  isHost: boolean;
  // What the Detective found, when the viewer may know it.
  check: boolean | undefined;
  canPick: boolean;
  picked: boolean;
  // Fellow Mafia who picked this player tonight.
  mafiaPickers: string[];
  doneLabel: string;
  onPick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        disabled={!canPick}
        onClick={onPick}
        aria-pressed={picked}
        aria-label={`${player.name}${isYou ? " (you)" : ""}${player.alive ? "" : ", out"}`}
        className={cn(
          "border-foreground/80 flex h-full w-full flex-col items-center gap-2 border-2 px-2 py-3 text-center transition-colors",
          canPick && "hover:bg-primary/10 cursor-pointer",
          picked && "bg-primary/15 ring-primary ring-2",
          !player.alive && "opacity-50",
        )}
      >
        <span
          className={cn(
            "flex size-12 items-center justify-center rounded-full border-2 font-mono text-base font-bold",
            player.role ? ROLE_STYLE[player.role] : "border-foreground/60 bg-background",
          )}
          aria-hidden
        >
          {player.alive ? initials(player.name) : <Ghost className="size-5" />}
        </span>
        <span className={cn("line-clamp-2 text-sm leading-tight font-medium", !player.alive && "line-through")}>
          {player.name}
          {isHost && <Crown className="text-primary ml-1 inline size-3.5" aria-label="Host" />}
        </span>
        <span className="flex min-h-5 flex-wrap items-center justify-center gap-1">
          {isYou && <span className={cn(LABEL, "text-primary text-[10px]")}>You</span>}
          {player.role && (
            <span className={cn("border px-1 font-mono text-[10px] font-semibold tracking-wider uppercase", ROLE_STYLE[player.role])}>
              {MAFIA_ROLES[player.role].label}
            </span>
          )}
          {!player.role && check !== undefined && (
            <span className={cn("border px-1 font-mono text-[10px] font-semibold tracking-wider uppercase", check ? ROLE_STYLE.mafia : ROLE_STYLE.doctor)}>
              {check ? "Mafia" : "Not Mafia"}
            </span>
          )}
          {player.done && (
            <span className={cn(LABEL, "text-muted-foreground flex items-center gap-0.5 text-[10px]")}>
              <Check className="size-3" />
              {doneLabel}
            </span>
          )}
          {mafiaPickers.length > 0 && <span className="text-[10px] text-[#D93025]">Picked by {mafiaPickers.join(", ")}</span>}
        </span>
      </button>
    </li>
  );
}
