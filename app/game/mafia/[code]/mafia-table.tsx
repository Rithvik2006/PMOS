"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Copy, Crosshair, Crown, Mic, MicOff, Moon, PhoneOff, Send, Sun, ThumbsUp, Users, Video, VideoOff, Vote } from "lucide-react";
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
  MAFIA_DEFAULT_CAPACITY,
  MAFIA_MIN_PLAYERS,
  MAFIA_ROLES,
  MAFIA_SKIP,
  mafiaRoleSummary,
  mafiaTablePath,
  type MafiaChannel,
  type MafiaChatMessage,
  type MafiaIncomingSignal,
  type MafiaPhase,
  type MafiaPlayerView,
  type MafiaResult,
  type MafiaRole,
  type MafiaView,
  type MafiaWinner,
} from "@/lib/games/mafia";
import { cn } from "@/lib/utils";
import { MafiaAvatar, mafiaSeedNumber, type MafiaMood } from "../mafia-avatar";
import { useMafiaCall } from "./use-mafia-call";
import "../mafia.css";

const LABEL = "font-mono text-[11px] tracking-[0.2em] uppercase";
const FRAME = "bg-card text-card-foreground border-foreground/80 border-2 shadow-[6px_6px_0_0_var(--color-primary)]";
const RULE = "border-foreground/80";
const ACTION =
  "border-foreground/80 bg-primary text-primary-foreground hover:bg-primary/90 border-2 px-4 py-2.5 font-mono text-sm font-semibold tracking-[0.15em] uppercase transition-all hover:-translate-y-0.5 active:translate-y-0 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50";
const QUIET =
  "border-foreground/80 hover:bg-muted border-2 px-4 py-2.5 font-mono text-sm font-semibold tracking-[0.15em] uppercase transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const ROUND = "border-foreground/80 flex h-9 items-center justify-center rounded-full border-2 transition-colors disabled:opacity-50";

const ROLE_STYLE: Record<MafiaRole, string> = {
  mafia: "border-[#D93025] bg-[#D93025] text-white",
  detective: "border-[#1A73E8] bg-[#1A73E8] text-white",
  doctor: "border-[#0F9D58] bg-[#0F9D58] text-white",
  jester: "border-[#F4B400] bg-[#F4B400] text-black",
  villager: "border-[#64748B] bg-[#64748B] text-white",
};

// The room's light, by time of day. Fixed colours: the scene is a picture,
// not part of TEA's theme.
const SCENE: Record<MafiaPhase, string> = {
  lobby: "linear-gradient(180deg, #2E2360 0%, #4B3A8C 55%, #6A4BA6 100%)",
  night: "linear-gradient(180deg, #060A1E 0%, #131C44 55%, #1E2B5E 100%)",
  day: "linear-gradient(180deg, #8FD3F4 0%, #FCE9B8 60%, #F7C97E 100%)",
  vote: "linear-gradient(180deg, #F9B384 0%, #E8806A 55%, #A9485A 100%)",
  ended: "linear-gradient(180deg, #2E2360 0%, #4B3A8C 55%, #6A4BA6 100%)",
};
const END_SCENE: Record<MafiaWinner, string> = {
  town: "linear-gradient(180deg, #7ED6A5 0%, #FDE9A9 60%, #F6C667 100%)",
  mafia: "linear-gradient(180deg, #1A0A10 0%, #4A0F1C 55%, #7A1626 100%)",
  jester: "linear-gradient(180deg, #5B3FB3 0%, #B14FC4 55%, #F4B400 100%)",
};

const STARS = Array.from({ length: 26 }, (_, i) => ({ left: (i * 37 + 11) % 100, top: (i * 53 + 7) % 46, delay: (i % 7) * 0.35, size: i % 4 === 0 ? 3 : 2 }));
const CONFETTI = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 29 + 5) % 100,
  delay: (i % 9) * 0.35,
  color: ["#F4B400", "#D93025", "#1A73E8", "#0F9D58", "#F26CA7", "#FFFFFF"][i % 6],
}));

const CHANNEL_LABEL: Record<MafiaChannel, string> = { table: "Table", mafia: "Mafia only", ghost: "Ghosts" };
// The pause between one answer from the server and the next question.
const POLL_MS = 1200;
const BUBBLE_MS = 6000;
const BANNER_MS = 2600;
const NIGHT_ACTORS: MafiaRole[] = ["mafia", "doctor", "detective"];

// The name under a seat: first name, plus a last initial when two players
// share it. The full name is still what screen readers and the log use.
function seatNames(players: MafiaPlayerView[]): Map<string, string> {
  const parts = players.map((p) => p.name.trim().split(/\s+/));
  return new Map(
    players.map((p, i) => {
      const [first, ...rest] = parts[i];
      const shared = parts.some((other, j) => j !== i && other[0].toLowerCase() === first.toLowerCase());
      const last = rest.at(-1);
      return [p.id, shared && last ? `${first} ${last[0].toUpperCase()}.` : first];
    }),
  );
}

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
  const [audioBlocked, setAudioBlocked] = useState(false);
  const revRef = useRef(initial.rev);
  const skewRef = useRef(0);
  const chatEnd = useRef<HTMLDivElement>(null);
  const code = view.code;

  // The call. In the lobby and after the game everyone hears everyone;
  // during play the living are muted at night and ghosts are heard only by
  // other ghosts.
  const openFloor = view.phase === "lobby" || view.phase === "ended";
  const youAlive = !!view.you?.alive;
  const rtc = useMafiaCall(
    code,
    view.youId,
    view.players.map((p) => p.id),
    openFloor || !youAlive || view.phase !== "night",
  );
  const { call } = rtc;
  const callPeers = Object.values(rtc.peers);
  const callStatus = !rtc.active ? null
    : callPeers.some((peer) => peer.failed)
      ? call.relay
        ? "A call connection failed. Leave the call and join again."
        : "A call connection failed. The server has no media relay for networks that block direct calls."
      : callPeers.some((peer) => !peer.connected)
        ? "Connecting audio and video…"
        : callPeers.length === 0
          ? "Waiting for another player to join the call."
          : null;

  const accept = useCallback((next: MafiaView) => {
    // Answers can arrive out of order; never step back to an older one.
    if (next.rev < revRef.current) return;
    revRef.current = next.rev;
    skewRef.current = next.now - Date.now();
    call.setPlayers(next.players.map((p) => p.id));
    setView(next);
  }, [call]);

  useEffect(() => {
    let stopped = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    // One request at a time: the next is only asked for once the last has
    // answered, so a slow connection never builds up a queue.
    async function poll() {
      try {
        const res = await fetch(`${mafiaTablePath(code)}/state${call.active ? "?call=1" : ""}`, { cache: "no-store" });
        if (stopped) return;
        if (res.status === 404) setGone(true);
        else if (res.ok) {
          const data = (await res.json()) as { view: MafiaView; signals: MafiaIncomingSignal[] };
          accept(data.view);
          call.handle(data.signals);
        }
      } catch {
        // Offline for a moment; the next poll catches up.
      }
      // Checks in faster while call links are still being set up.
      if (!stopped) next = setTimeout(poll, call.busy() ? 500 : POLL_MS);
    }
    void poll();
    const ticking = setInterval(() => setServerNow(Date.now() + skewRef.current), 500);
    return () => {
      stopped = true;
      clearTimeout(next);
      clearInterval(ticking);
    };
  }, [accept, call, code]);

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
        ? `${players.length} / ${view.capacity} seats filled. ${MAFIA_MIN_PLAYERS - players.length} more needed to start.`
        : `${players.length} / ${view.capacity} seats filled. ${mafiaRoleSummary(players.length)}.`;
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

  // The splash that announces a new phase for a moment.
  const sincePhase = serverNow === null ? null : serverNow - view.phaseStartedAt;
  const banner =
    sincePhase !== null && sincePhase >= 0 && sincePhase < BANNER_MS
      ? phase === "night"
        ? `Night ${view.round}`
        : phase === "day"
          ? "Good morning"
          : phase === "vote"
            ? "Time to vote"
            : null
      : null;

  // What each player last said, shown over their head for a moment.
  const bubbles = new Map<string, MafiaChatMessage>();
  if (serverNow !== null) for (const m of view.chat) if (serverNow - m.at < BUBBLE_MS) bubbles.set(m.from, m);

  // Seats go round the table with you at the bottom.
  const grid = view.capacity > MAFIA_DEFAULT_CAPACITY;
  const n = Math.max(players.length, phase === "lobby" ? MAFIA_MIN_PLAYERS : 0);
  const youIndex = Math.max(
    0,
    players.findIndex((p) => p.id === view.youId),
  );
  const place = (i: number) => {
    const angle = Math.PI / 2 + ((i - youIndex) * 2 * Math.PI) / n;
    return { left: 50 + 41 * Math.cos(angle), top: 46 + 33 * Math.sin(angle) };
  };
  const seatWidth = n <= 8 ? "clamp(3.8rem, 13vw, 7rem)" : n <= 12 ? "clamp(3rem, 9.5vw, 5.4rem)" : "clamp(2.6rem, 7.5vw, 4.4rem)";
  const shortNames = seatNames(players);

  function moodOf(p: MafiaPlayerView, shownRole: MafiaRole | null, isYou: boolean): MafiaMood {
    if (!p.alive && phase !== "ended") return "ghost";
    if (phase === "ended") {
      if (!view.winner || !p.role) return p.alive ? "awake" : "ghost";
      const won = view.winner === "mafia" ? p.role === "mafia" : view.winner === "jester" ? p.role === "jester" : p.role !== "mafia" && p.role !== "jester";
      return won ? "happy" : "worried";
    }
    if (phase === "night") return (isYou ? !!night?.action : !!shownRole && NIGHT_ACTORS.includes(shownRole)) ? "awake" : "asleep";
    if (phase === "lobby") return "happy";
    return phase === "vote" && !p.done ? "worried" : "awake";
  }

  const scene = phase === "ended" && view.winner ? END_SCENE[view.winner] : SCENE[phase];

  return (
    <div className={cn(FRAME, "grid lg:grid-cols-[minmax(0,1fr)_21rem]")} data-phase={phase}>
      <div className="flex min-w-0 flex-col">
        <div className={cn(RULE, "flex flex-wrap items-center justify-between gap-3 border-b-2 px-4 py-3")}>
          <p className={cn(LABEL, "text-primary flex items-center gap-2")} aria-label="Phase">
            {phase === "night" ? <Moon className="size-4" /> : phase === "vote" ? <Vote className="size-4" /> : phase === "day" ? <Sun className="size-4" /> : <Users className="size-4" />}
            {phaseLabel}
          </p>
          {remaining !== null && (
            <p
              className={cn("font-mono text-2xl leading-none font-bold tabular-nums", remaining <= 10_000 && "text-destructive mafia-pop")}
              key={remaining <= 10_000 ? Math.ceil(remaining / 1000) : "calm"}
              aria-label="Time left"
            >
              {clock(remaining)}
            </p>
          )}
          <div className="flex items-center gap-3">
            {view.joined && !rtc.active && (
              <button type="button" className={cn(ROUND, "bg-[#0F9D58] px-3 text-white")} disabled={rtc.starting} onClick={rtc.join} aria-label="Join call">
                <Video className="size-4" />
                <span className={cn(LABEL, "ml-1.5")}>{rtc.starting ? "Joining…" : "Join call"}</span>
              </button>
            )}
            {rtc.active && (
              <div className="flex items-center gap-1.5" role="group" aria-label="Call controls">
                {audioBlocked && <button type="button" className={cn(ROUND, "px-2 text-xs")} onClick={() => {
                  setAudioBlocked(false);
                  document.querySelectorAll<HTMLAudioElement>("audio[data-mafia-remote]:not([data-muted='true'])").forEach((audio) => {
                    void audio.play().catch(() => setAudioBlocked(true));
                  });
                }}>Enable sound</button>}
                {rtc.hasMicrophone && (
                  <button type="button" className={cn(ROUND, "w-9", !rtc.micOn && "bg-[#D93025] text-white")} aria-pressed={rtc.micOn} aria-label={rtc.micOn ? "Mute microphone" : "Unmute microphone"} onClick={rtc.toggleMic}>
                    {rtc.micOn ? <Mic className="size-4" /> : <MicOff className="size-4" />}
                  </button>
                )}
                {rtc.hasCamera && (
                  <button type="button" className={cn(ROUND, "w-9", !rtc.camOn && "bg-[#D93025] text-white")} aria-pressed={rtc.camOn} aria-label={rtc.camOn ? "Turn camera off" : "Turn camera on"} onClick={rtc.toggleCam}>
                    {rtc.camOn ? <Video className="size-4" /> : <VideoOff className="size-4" />}
                  </button>
                )}
                <button type="button" className={cn(ROUND, "w-9 bg-[#D93025] text-white")} aria-label="Leave call" onClick={rtc.leave}>
                  <PhoneOff className="size-4" />
                </button>
              </div>
            )}
            <button type="button" onClick={copyInvite} className={cn(LABEL, "hover:text-primary flex items-center gap-2")} aria-label="Copy invite link">
              Table <b className="text-base tracking-[0.3em]">{code}</b>
              <Copy className="size-3.5" />
            </button>
          </div>
        </div>

        {callStatus && (
          <p role="status" className="text-muted-foreground px-4 py-2 text-sm">{callStatus}</p>
        )}
        {/* The room */}
        <div className={cn("relative w-full overflow-hidden", grid ? "px-3 py-5 sm:px-5" : "aspect-[4/5] sm:aspect-[16/11]")} style={{ background: scene }}>
          {phase === "night" && (
            <>
              {STARS.map((s, i) => (
                <span
                  key={i}
                  className="mafia-twinkle absolute rounded-full bg-white"
                  style={{ left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size, animationDelay: `${s.delay}s` }}
                />
              ))}
              <span className="absolute top-[5%] right-[7%] size-12 rounded-full bg-[#FDF6D8] shadow-[0_0_40px_12px_rgba(253,246,216,0.35)] sm:size-16">
                <span className="absolute top-[18%] left-[52%] size-[62%] rounded-full bg-[#131C44]/90" />
              </span>
            </>
          )}
          {phase === "day" && (
            <span className="absolute -top-8 -right-8 size-32 sm:size-40">
              <span
                className="mafia-rays absolute inset-0 rounded-full"
                style={{ background: "repeating-conic-gradient(rgba(255,214,102,0.55) 0deg 10deg, transparent 10deg 24deg)" }}
              />
              <span className="absolute inset-[26%] rounded-full bg-[#FFD666] shadow-[0_0_40px_10px_rgba(255,214,102,0.6)]" />
            </span>
          )}

          {/* The table */}
          {!grid && <div className="absolute top-[24%] left-[19%] h-[48%] w-[62%] rounded-[50%] bg-black/30 blur-md" style={{ transform: "translateY(7%)" }} />}
          <div
            className={cn(
              "flex flex-col items-center justify-center text-center text-white shadow-[inset_0_0_40px_rgba(0,0,0,0.45)]",
              grid ? "relative rounded-lg border-2 border-[#6B4226] p-3" : "absolute top-[24%] left-[19%] h-[48%] w-[62%] rounded-[50%] border-[6px] border-[#6B4226] px-[9%] sm:border-8",
            )}
            style={{
              background: phase === "night" ? "radial-gradient(circle at 50% 40%, #1F5A41, #0E3324)" : "radial-gradient(circle at 50% 35%, #3FA873, #1D6B48)",
            }}
          >
            <p className="font-mono text-sm leading-tight font-bold drop-shadow sm:text-lg" aria-label="Headline">
              {headline}
            </p>
            {detail && (
              <p className="mt-1 line-clamp-4 text-[11px] leading-snug text-white/85 sm:text-sm" aria-label="Detail">
                {detail}
              </p>
            )}
          </div>

          <ul aria-label="Players" className={grid ? "relative mt-5 grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-6 xl:grid-cols-8" : undefined}>
            {Array.from({ length: n }, (_, i) => {
              const p = players[i];
              const spot = place(i);
              const seatStyle = grid ? undefined : { left: `${spot.left}%`, top: `${spot.top}%`, width: seatWidth };
              if (!p)
                return (
                  <li
                    key={`empty-${i}`}
                    className={cn("text-center", grid ? "mx-auto w-full max-w-16" : "absolute -translate-x-1/2 -translate-y-1/2")}
                    style={seatStyle}
                    aria-hidden
                  >
                    <span className="mx-auto flex aspect-square w-[78%] items-center justify-center rounded-full border-2 border-dashed border-white/50 font-mono text-lg text-white/60">
                      ?
                    </span>
                    <span className="mt-1 block text-[10px] text-white/60">Empty seat</span>
                  </li>
                );
              const isYou = p.id === view.youId;
              // Cards of the living (your own, fellow Mafia's, the Detective's
              // findings) stay face down until you choose to look.
              const shownRole = p.alive && phase !== "ended" && !cardShown ? null : p.role;
              const check = cardShown || phase === "ended" ? checkOf.get(p.id) : undefined;
              const canPick = pickable.includes(p.id);
              const isPicked = picked === p.id || (phase === "night" && !picked && night?.target === p.id) || (phase === "vote" && view.yourVote === p.id);
              const mafiaPickers = night?.mafiaPicks.filter((m) => m.target === p.id && m.id !== view.youId).map((m) => nameOf(m.id)) ?? [];
              const mood = moodOf(p, shownRole, isYou);
              const bubble = bubbles.get(p.id);
              // Their camera, when they're on the call and the game lets them be seen.
              const peer = isYou ? undefined : rtc.peers[p.id];
              const feed = !rtc.active ? null : isYou ? (rtc.camOn && rtc.hasCamera ? rtc.localStream : null) : peer?.cam && peer.stream?.getVideoTracks().length ? peer.stream : null;
              const onCamera = !!feed && (openFloor || (p.alive && phase !== "night"));
              const micOff = rtc.active && (isYou ? !rtc.micOn : !!peer && !peer.mic);
              return (
                <li
                  key={p.id}
                  className={cn(grid ? "relative mx-auto w-full min-w-0 max-w-20" : "absolute -translate-x-1/2 -translate-y-1/2", isYou && "z-10")}
                  style={seatStyle}
                >
                  {bubble && (
                    <span
                      key={bubble.id}
                      className={cn(
                        "mafia-pop absolute bottom-[calc(100%-0.25rem)] z-20 w-max max-w-40 rounded-2xl px-2.5 py-1 text-left text-xs leading-snug shadow-lg",
                        bubble.channel === "mafia" ? "bg-[#D93025] text-white" : bubble.channel === "ghost" ? "bg-white/70 text-slate-800 italic" : "bg-white text-slate-900",
                        grid ? "inset-x-0 w-auto break-words" : spot.left < 30 ? "left-0 rounded-bl-sm" : spot.left > 70 ? "right-0 rounded-br-sm" : "left-1/2 -translate-x-1/2",
                      )}
                    >
                      <span className="line-clamp-3">{bubble.text}</span>
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={!canPick}
                    onClick={() => setSelected({ key: phaseKey, id: p.id })}
                    aria-pressed={isPicked}
                    aria-label={`${p.name}${isYou ? " (you)" : ""}${p.alive ? "" : ", out"}`}
                    className={cn("group flex w-full flex-col items-center", canPick && "cursor-pointer")}
                  >
                    <span className="mafia-bob relative block w-full" style={{ animationDelay: `${(mafiaSeedNumber(p.id) % 12) * -0.27}s` }}>
                      <span
                        className={cn(
                          "relative mx-auto block aspect-square w-[88%] overflow-hidden rounded-full border-[3px] transition-transform",
                          p.alive ? "border-white/80 bg-white/25" : "border-white/30 bg-white/10",
                          isYou && "border-[#FDE047]",
                          canPick && "group-hover:scale-110",
                          isPicked && "scale-110 border-[#FDE047] ring-4 ring-[#FDE047]/70",
                          phase === "night" && mood === "asleep" && "brightness-75",
                        )}
                      >
                        <MafiaAvatar seed={p.id} role={shownRole} mood={mood} className="h-[118%] w-full" />
                        {onCamera && feed && <StreamVideo stream={feed} mirrored={isYou} />}
                      </span>
                      {canPick && !isPicked && <span className="mafia-pulse pointer-events-none absolute inset-x-[6%] top-0 aspect-square rounded-full border-2 border-[#FDE047]" />}
                      {p.id === view.hostId && <Crown className="absolute -top-2.5 left-1/2 size-4 -translate-x-1/2 fill-[#FDE047] text-[#B45309]" aria-label="Host" />}
                      {mood === "asleep" && (
                        <span className="mafia-zzz absolute top-0 right-0 font-mono text-xs font-bold text-white" style={{ animationDelay: `${(mafiaSeedNumber(p.id) % 5) * 0.5}s` }}>
                          z
                        </span>
                      )}
                      {micOff && (
                        <span className="absolute top-0 -left-0.5 flex size-5 items-center justify-center rounded-full bg-black/70 text-white shadow" title="Microphone off">
                          <MicOff className="size-3" />
                        </span>
                      )}
                      {p.done && (
                        <span className="mafia-pop absolute -right-0.5 bottom-0 flex size-5 items-center justify-center rounded-full bg-[#0F9D58] text-white shadow" title={phase === "vote" ? "Voted" : "Ready"}>
                          {phase === "vote" ? <Check className="size-3" /> : <ThumbsUp className="size-3" />}
                        </span>
                      )}
                      {mafiaPickers.length > 0 && (
                        <span className="mafia-pop absolute -bottom-0.5 -left-0.5 flex size-5 items-center justify-center rounded-full bg-[#D93025] text-white shadow" title={`Picked by ${mafiaPickers.join(", ")}`}>
                          <Crosshair className="size-3" />
                        </span>
                      )}
                    </span>
                    <span
                      className={cn(
                        "mt-1 line-clamp-1 max-w-[130%] rounded-full px-2 py-0.5 text-[11px] leading-tight font-semibold break-all sm:text-sm",
                        isYou ? "bg-[#FDE047] text-black" : "bg-black/55 text-white",
                        !p.alive && "line-through opacity-70",
                      )}
                    >
                      {shortNames.get(p.id) ?? p.name}
                    </span>
                    <span className="mt-0.5 flex min-h-4 flex-wrap items-center justify-center gap-1">
                      {shownRole && (
                        <span className={cn("rounded-sm border px-1 font-mono text-[9px] font-bold tracking-wider uppercase", ROLE_STYLE[shownRole])}>
                          {MAFIA_ROLES[shownRole].label}
                        </span>
                      )}
                      {!shownRole && check !== undefined && (
                        <span className={cn("rounded-sm border px-1 font-mono text-[9px] font-bold tracking-wider uppercase", check ? ROLE_STYLE.mafia : ROLE_STYLE.doctor)}>
                          {check ? "Mafia" : "Not Mafia"}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {rtc.active &&
            Object.entries(rtc.peers).map(([id, peer]) => {
              const speaker = players.find((p) => p.id === id);
              if (!peer.stream?.getAudioTracks().length || !speaker) return null;
              const audible = peer.mic && (openFloor || (speaker.alive ? phase !== "night" : !youAlive));
              return <StreamAudio key={id} stream={peer.stream} muted={!audible} onBlocked={setAudioBlocked} />;
            })}

          {banner && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/35" key={phaseKey}>
              <p
                className={cn(
                  "mafia-banner border-4 px-6 py-3 font-mono text-3xl font-black tracking-[0.15em] uppercase shadow-[8px_8px_0_0_rgba(0,0,0,0.5)] sm:text-5xl",
                  phase === "night" ? "border-white bg-[#131C44] text-white" : phase === "vote" ? "border-black bg-[#D93025] text-white" : "border-black bg-[#FFD666] text-black",
                )}
              >
                {banner}
              </p>
            </div>
          )}
          {phase === "ended" && view.winner && (
            <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden" aria-hidden>
              {CONFETTI.map((c, i) => (
                <span key={i} className="mafia-confetti absolute top-0 h-3 w-2" style={{ left: `${c.left}%`, background: c.color, animationDelay: `${c.delay}s` }} />
              ))}
            </div>
          )}
        </div>

        <div className={cn(RULE, "flex flex-wrap items-center gap-3 border-t-2 px-4 py-3")}>
          {phase === "lobby" && !view.joined && (
            <button
              type="button"
              className={ACTION}
              disabled={pending || players.length >= view.capacity}
              onClick={() => run(() => joinMafiaTable(code), "You're in.")}
            >
              Take a seat
            </button>
          )}
          {phase === "lobby" && view.joined && isHost && (
            <button type="button" className={ACTION} disabled={pending || players.length < MAFIA_MIN_PLAYERS} onClick={() => run(() => startMafiaGame(code))}>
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
          {rtc.active && phase === "night" && youAlive && <p className="text-muted-foreground text-sm">Mics are off for the night.</p>}
          {rtc.active && !openFloor && view.joined && !youAlive && <p className="text-muted-foreground text-sm">Only other ghosts can hear you.</p>}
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
          <div className={cn(RULE, "border-b-2 px-4 py-3")}>
            <p className={cn(LABEL, "text-muted-foreground mb-2")}>Your card</p>
            {cardShown ? (
              <div key="front" className={cn("mafia-flip flex gap-3 rounded-xl border-2 p-3", ROLE_STYLE[you.role])}>
                <span className="block w-20 shrink-0 self-center overflow-hidden rounded-full border-2 border-white/70 bg-white/25">
                  <MafiaAvatar seed={view.youId} role={you.role} mood={you.alive || phase === "ended" ? "happy" : "ghost"} className="h-[118%] w-full" />
                </span>
                <div className="min-w-0" aria-label="Your card">
                  <p className="font-mono text-base font-black tracking-[0.2em] uppercase">{MAFIA_ROLES[you.role].label}</p>
                  <p className="mt-1 text-xs leading-snug opacity-90">{MAFIA_ROLES[you.role].blurb}</p>
                  {!you.alive && phase !== "ended" && <p className="mt-1 text-xs font-semibold">You&apos;re out. You see every card now; don&apos;t tell the living.</p>}
                </div>
              </div>
            ) : (
              <div
                key="back"
                className="mafia-flip border-foreground/80 flex min-h-24 items-center justify-center rounded-xl border-2 p-3 text-center text-white"
                style={{ background: "repeating-linear-gradient(45deg, #2E2360 0 10px, #3B2D7A 10px 20px)" }}
              >
                <p className="text-xs">Hidden. Check it when nobody can see your screen.</p>
              </div>
            )}
            <button type="button" className={cn(QUIET, "mt-2 w-full py-1.5 text-xs")} aria-pressed={cardShown} onClick={() => setCardShown((v) => !v)}>
              {cardShown ? "Hide my card" : "See my card"}
            </button>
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
                <p key={m.id} className="flex items-start gap-1.5">
                  <span className="bg-muted mt-0.5 block size-5 shrink-0 overflow-hidden rounded-full">
                    <MafiaAvatar seed={m.from} className="h-[118%] w-full" />
                  </span>
                  <span className="min-w-0 break-words">
                    {m.channel !== "table" && (
                      <span className={cn(LABEL, "mr-1.5", m.channel === "mafia" ? "text-[#D93025]" : "text-muted-foreground")}>
                        {m.channel === "mafia" ? "Mafia" : "Ghost"}
                      </span>
                    )}
                    <b>{m.from === view.youId ? "You" : m.name}:</b> {m.text}
                  </span>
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
  );
}

function StreamVideo({ stream, mirrored }: { stream: MediaStream; mirrored: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const track = stream.getVideoTracks()[0];
    const hide = () => setPlaying(false);
    const resume = () => { void video.play().catch(hide); };
    video.srcObject = stream;
    track?.addEventListener("mute", hide);
    track?.addEventListener("ended", hide);
    track?.addEventListener("unmute", resume);
    resume();
    return () => {
      track?.removeEventListener("mute", hide);
      track?.removeEventListener("ended", hide);
      track?.removeEventListener("unmute", resume);
      video.srcObject = null;
    };
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted onPlaying={() => setPlaying(true)} onEmptied={() => setPlaying(false)}
    className={cn("absolute inset-0 h-full w-full object-cover", !playing && "opacity-0", mirrored && "-scale-x-100")} />;
}

function StreamAudio({ stream, muted, onBlocked }: { stream: MediaStream; muted: boolean; onBlocked: (blocked: boolean) => void }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream;
  }, [stream]);
  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;
    audio.muted = muted;
    if (!muted) void audio.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "NotAllowedError") onBlocked(true);
    });
  }, [stream, muted, onBlocked]);
  return <audio ref={ref} autoPlay data-muted={muted} data-mafia-remote />;
}
