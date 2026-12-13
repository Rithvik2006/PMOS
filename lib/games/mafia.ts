// Mafia rules and the shapes a browser is allowed to see. The full game
// (everyone's role, night picks, votes) lives only on the server, in
// mafia-server.ts; a MafiaView is one player's slice of it.

export const MAFIA_MIN_PLAYERS = 5;
export const MAFIA_DEFAULT_CAPACITY = 16;
export const MAFIA_MAX_PLAYERS = 32;
export type MafiaCapacity = typeof MAFIA_DEFAULT_CAPACITY | typeof MAFIA_MAX_PLAYERS;
export const MAFIA_NIGHT_MS = 45_000;
// A night never ends faster than this, so a quick night doesn't give away
// that few people had something to do.
export const MAFIA_NIGHT_MIN_MS = 12_000;
export const MAFIA_DAY_MS = 180_000;
export const MAFIA_VOTE_MS = 60_000;
export const MAFIA_CHAT_MAX = 300;
export const MAFIA_SKIP = "skip";

export type MafiaRole = "mafia" | "detective" | "doctor" | "jester" | "villager";
export type MafiaPhase = "lobby" | "night" | "day" | "vote" | "ended";
export type MafiaWinner = "town" | "mafia" | "jester";
export type MafiaChannel = "table" | "mafia" | "ghost";

export const MAFIA_ROLES: Record<MafiaRole, { label: string; side: string; blurb: string }> = {
  mafia: {
    label: "Mafia",
    side: "Plays for the Mafia",
    blurb: "Each night, agree with the other Mafia on someone to remove. By day, blend in. You win when the Mafia are as many as everyone else.",
  },
  detective: {
    label: "Detective",
    side: "Plays for the town",
    blurb: "Each night, investigate one player and learn whether they are Mafia. Only you see the answer, so decide how to use it.",
  },
  doctor: {
    label: "Doctor",
    side: "Plays for the town",
    blurb: "Each night, protect one player (yourself included) from the Mafia. You can't protect the same player two nights in a row.",
  },
  jester: {
    label: "Jester",
    side: "Plays for themselves",
    blurb: "You win alone if the town votes you out. Look just guilty enough.",
  },
  villager: {
    label: "Villager",
    side: "Plays for the town",
    blurb: "No night power. Listen, argue, and vote the Mafia out before they outnumber you.",
  },
};

// How many of each role a table of `players` is dealt.
export function mafiaRoleCounts(players: number): Record<MafiaRole, number> {
  const mafia = players > MAFIA_DEFAULT_CAPACITY ? Math.floor(players / 4) : players >= 11 ? 3 : players >= 7 ? 2 : 1;
  const jester = players >= 8 ? 1 : 0;
  return { mafia, detective: 1, doctor: 1, jester, villager: Math.max(0, players - mafia - 2 - jester) };
}

export function mafiaRoleSummary(players: number): string {
  const counts = mafiaRoleCounts(players);
  return (Object.keys(counts) as MafiaRole[])
    .filter((r) => counts[r] > 0)
    .map((r) => `${counts[r]} ${MAFIA_ROLES[r].label}${counts[r] > 1 && r !== "mafia" ? "s" : ""}`)
    .join(", ");
}

export type MafiaPlayerView = {
  id: string;
  name: string;
  alive: boolean;
  // Null unless the viewer is allowed to know it.
  role: MafiaRole | null;
  // In the vote: has voted. In the day: is ready to vote.
  done: boolean;
};

export type MafiaEvent = {
  id: number;
  round: number;
  tone: "night" | "death" | "calm" | "vote" | "end";
  text: string;
  // For a vote: who got how many, most first.
  tally?: { name: string; votes: number }[];
};

export type MafiaChatMessage = { id: number; channel: MafiaChannel; from: string; name: string; text: string; at: number };

export type MafiaNightView = {
  // What the viewer can do tonight; null when they have nothing to do.
  action: "kill" | "save" | "check" | null;
  // Players they may pick.
  targets: string[];
  // Their pick so far.
  target: string | null;
  // False once the pick can no longer be changed.
  canChange: boolean;
  // For the Mafia: what each of them has picked.
  mafiaPicks: { id: string; target: string }[];
};

export type MafiaView = {
  code: string;
  capacity: MafiaCapacity;
  rev: number;
  phase: MafiaPhase;
  round: number;
  hostId: string;
  youId: string;
  // False for someone looking at a table they haven't joined.
  joined: boolean;
  // Server clock, so countdowns don't depend on the device's.
  now: number;
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  players: MafiaPlayerView[];
  you: { role: MafiaRole | null; alive: boolean } | null;
  night: MafiaNightView | null;
  // The Detective's findings (everyone's once the game is over).
  checks: { round: number; targetId: string; mafia: boolean }[];
  // The viewer's vote this round (a player id, MAFIA_SKIP, or null).
  yourVote: string | null;
  events: MafiaEvent[];
  chat: MafiaChatMessage[];
  // Channels the viewer can write to right now.
  canWrite: MafiaChannel[];
  winner: MafiaWinner | null;
};

// Setup messages two players' browsers pass (through the server) to start
// or end the voice and video link between them.
export type MafiaSignal =
  | { type: "hello" | "ready" | "bye"; session?: string }
  // `attempt` ties an answer to the offer it replies to.
  | { type: "offer" | "answer"; attempt: string; sdp: string; cam: boolean; mic: boolean }
  | { type: "ice"; attempt: string; candidates: RTCIceCandidateInit[] }
  | { type: "state"; cam: boolean; mic: boolean };
export type MafiaIncomingSignal = { from: string; signal: MafiaSignal };

// Checks a signal that came from a browser before it is stored or used.
export function parseMafiaSignal(raw: unknown): MafiaSignal | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  if (s.type === "hello" || s.type === "ready" || s.type === "bye") {
    if (s.session === undefined) return { type: s.type };
    return typeof s.session === "string" && s.session.length > 0 && s.session.length <= 64
      ? { type: s.type, session: s.session }
      : null;
  }
  if (s.type === "ice") {
    if (typeof s.attempt !== "string" || !s.attempt || s.attempt.length > 64 ||
        !Array.isArray(s.candidates) || s.candidates.length === 0 || s.candidates.length > 32) return null;
    const candidates: RTCIceCandidateInit[] = [];
    for (const raw of s.candidates) {
      if (!raw || typeof raw !== "object") return null;
      const { candidate, sdpMid, sdpMLineIndex } = raw;
      if (typeof candidate !== "string" || !candidate.startsWith("candidate:") || candidate.length > 2048 ||
          (sdpMid != null && (typeof sdpMid !== "string" || sdpMid.length > 64)) ||
          (sdpMLineIndex != null && (!Number.isInteger(sdpMLineIndex) || sdpMLineIndex < 0 || sdpMLineIndex > 32)) ||
          (sdpMid == null && sdpMLineIndex == null)) return null;
      candidates.push({ candidate, sdpMid: sdpMid ?? null, sdpMLineIndex: sdpMLineIndex ?? null });
    }
    return { type: "ice", attempt: s.attempt, candidates };
  }
  if (typeof s.cam !== "boolean" || typeof s.mic !== "boolean") return null;
  if (s.type === "state") return { type: "state", cam: s.cam, mic: s.mic };
  if ((s.type === "offer" || s.type === "answer") && typeof s.sdp === "string" && s.sdp.length < 30_000 && typeof s.attempt === "string" && s.attempt.length <= 64)
    return { type: s.type, attempt: s.attempt, sdp: s.sdp, cam: s.cam, mic: s.mic };
  return null;
}

export type MafiaResult = { ok: true; view: MafiaView } | { ok: false; error: string };

export const mafiaTablePath = (code: string) => `/game/mafia/${code}`;

// Table codes leave out letters and digits that look alike.
export const MAFIA_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const MAFIA_CODE_LENGTH = 5;
export function normalizeMafiaCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  return code.length === MAFIA_CODE_LENGTH && [...code].every((c) => MAFIA_CODE_ALPHABET.includes(c)) ? code : null;
}
