// The Mafia game itself: plain functions over one table's full state.
// Never import this from a client component; the state holds every secret.
// mafia-server.ts stores the state and decides who may call what.
import {
  MAFIA_CHAT_MAX,
  MAFIA_DAY_MS,
  MAFIA_DEFAULT_CAPACITY,
  MAFIA_MIN_PLAYERS,
  MAFIA_NIGHT_MIN_MS,
  MAFIA_NIGHT_MS,
  MAFIA_ROLES,
  MAFIA_SKIP,
  MAFIA_VOTE_MS,
  mafiaRoleCounts,
  type MafiaCapacity,
  type MafiaChannel,
  type MafiaChatMessage,
  type MafiaEvent,
  type MafiaNightView,
  type MafiaPhase,
  type MafiaRole,
  type MafiaView,
  type MafiaWinner,
} from "@/lib/games/mafia";

export type MafiaPlayer = { id: string; name: string; role: MafiaRole | null; alive: boolean };

export type MafiaState = {
  // Tables saved before room sizes were introduced have no capacity field.
  capacity?: MafiaCapacity;
  players: MafiaPlayer[];
  phase: MafiaPhase;
  round: number;
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  // Tonight's picks: each Mafia member's victim, the Doctor's patient, the
  // Detective's suspect.
  night: { kill: Record<string, string>; save: string | null; check: string | null };
  // Who the Doctor protected last night (they can't be protected again).
  lastSave: string | null;
  checks: { round: number; targetId: string; mafia: boolean }[];
  // Players ready to cut the discussion short.
  ready: string[];
  votes: Record<string, string>;
  events: MafiaEvent[];
  chat: MafiaChatMessage[];
  winner: MafiaWinner | null;
  // Last id handed to an event or chat message.
  seq: number;
};

// A rule was broken or the move came too late; the message is for the player.
export class MafiaError extends Error {}

// Returns a whole number from 0 up to (not including) n.
export type Rng = (n: number) => number;

const CHAT_KEEP = 200;

export function newMafiaState(host: { id: string; name: string }, now: number, capacity: MafiaCapacity = MAFIA_DEFAULT_CAPACITY): MafiaState {
  return {
    capacity,
    players: [{ id: host.id, name: host.name, role: null, alive: true }],
    phase: "lobby",
    round: 0,
    phaseStartedAt: now,
    phaseEndsAt: null,
    night: { kill: {}, save: null, check: null },
    lastSave: null,
    checks: [],
    ready: [],
    votes: {},
    events: [],
    chat: [],
    winner: null,
    seq: 0,
  };
}

const find = (state: MafiaState, id: string) => state.players.find((p) => p.id === id);
const living = (state: MafiaState) => state.players.filter((p) => p.alive);
const nameOf = (state: MafiaState, id: string) => find(state, id)?.name ?? "Someone";
const roleLabel = (role: MafiaRole | null) => (role ? MAFIA_ROLES[role].label : "player");
const article = (role: MafiaRole | null) => (role === "mafia" ? "" : "the ");

function log(state: MafiaState, tone: MafiaEvent["tone"], text: string, tally?: MafiaEvent["tally"]) {
  state.events.push({ id: ++state.seq, round: state.round, tone, text, ...(tally ? { tally } : {}) });
}

function mustBePlaying(state: MafiaState, userId: string, phase: MafiaPhase): MafiaPlayer {
  const player = find(state, userId);
  if (!player) throw new MafiaError("You aren't at this table.");
  if (state.phase !== phase) throw new MafiaError("Too late — the game has moved on.");
  if (!player.alive) throw new MafiaError("You're out of the game.");
  return player;
}

// ---------- The lobby ----------

export function joinMafia(state: MafiaState, user: { id: string; name: string }) {
  if (find(state, user.id)) return;
  if (state.phase !== "lobby") throw new MafiaError("This game has already started. Ask the host for the next one.");
  const capacity = state.capacity ?? MAFIA_DEFAULT_CAPACITY;
  if (state.players.length >= capacity) throw new MafiaError(`This table is full (${capacity} players).`);
  state.players.push({ id: user.id, name: user.name, role: null, alive: true });
}

// Leaving is only for the lobby or once a game is over; mid-game it would
// give the role away. Returns false when the table is now empty.
export function leaveMafia(state: MafiaState, userId: string): boolean {
  if (state.phase !== "lobby" && state.phase !== "ended") throw new MafiaError("You can't leave in the middle of a game.");
  state.players = state.players.filter((p) => p.id !== userId);
  return state.players.length > 0;
}

export function startMafia(state: MafiaState, now: number, rng: Rng) {
  if (state.phase !== "lobby") throw new MafiaError("The game has already started.");
  const n = state.players.length;
  if (n < MAFIA_MIN_PLAYERS) throw new MafiaError(`Mafia needs at least ${MAFIA_MIN_PLAYERS} players.`);
  const counts = mafiaRoleCounts(n);
  const deck = (Object.keys(counts) as MafiaRole[]).flatMap((role) => Array.from({ length: counts[role] }, () => role));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  state.players.forEach((p, i) => {
    p.role = deck[i];
    p.alive = true;
  });
  state.round = 1;
  state.checks = [];
  state.events = [];
  state.lastSave = null;
  state.winner = null;
  state.chat = state.chat.filter((m) => m.channel === "table");
  log(state, "night", "The cards are dealt. Night falls on the town.");
  beginNight(state, now);
}

export function playMafiaAgain(state: MafiaState, now: number) {
  if (state.phase !== "ended") throw new MafiaError("This game isn't over yet.");
  state.players.forEach((p) => {
    p.role = null;
    p.alive = true;
  });
  state.phase = "lobby";
  state.round = 0;
  state.phaseStartedAt = now;
  state.phaseEndsAt = null;
  state.night = { kill: {}, save: null, check: null };
  state.votes = {};
  state.ready = [];
  state.winner = null;
}

// The host calling the game off; everyone's card is shown.
export function stopMafia(state: MafiaState) {
  if (state.phase === "lobby" || state.phase === "ended") throw new MafiaError("There's no game running.");
  finish(state, null, "The host ended the game.");
}

// ---------- Night ----------

function beginNight(state: MafiaState, now: number) {
  state.phase = "night";
  state.phaseStartedAt = now;
  state.phaseEndsAt = now + MAFIA_NIGHT_MS;
  state.night = { kill: {}, save: null, check: null };
  state.votes = {};
  state.ready = [];
}

function nightAction(player: MafiaPlayer): MafiaNightView["action"] {
  if (!player.alive) return null;
  return player.role === "mafia" ? "kill" : player.role === "doctor" ? "save" : player.role === "detective" ? "check" : null;
}

function nightTargets(state: MafiaState, player: MafiaPlayer): string[] {
  const action = nightAction(player);
  const alive = living(state);
  if (action === "kill") return alive.filter((p) => p.role !== "mafia").map((p) => p.id);
  if (action === "save") return alive.filter((p) => p.id !== state.lastSave).map((p) => p.id);
  if (action === "check") return alive.filter((p) => p.id !== player.id).map((p) => p.id);
  return [];
}

function nightPick(state: MafiaState, player: MafiaPlayer): string | null {
  const action = nightAction(player);
  if (action === "kill") return state.night.kill[player.id] ?? null;
  if (action === "save") return state.night.save;
  if (action === "check") return state.night.check;
  return null;
}

export function mafiaNightAct(state: MafiaState, userId: string, targetId: string) {
  const player = mustBePlaying(state, userId, "night");
  const action = nightAction(player);
  if (!action) throw new MafiaError("You have nothing to do tonight.");
  if (!nightTargets(state, player).includes(targetId)) throw new MafiaError("You can't pick that player.");
  if (action === "kill") state.night.kill[player.id] = targetId;
  else if (action === "save") state.night.save = targetId;
  else {
    // The Detective learns the answer straight away, so the pick is final.
    if (state.night.check) throw new MafiaError("You've already investigated someone tonight.");
    state.night.check = targetId;
    state.checks.push({ round: state.round, targetId, mafia: find(state, targetId)?.role === "mafia" });
  }
}

function resolveNight(state: MafiaState, now: number, rng: Rng) {
  const counts = new Map<string, number>();
  for (const p of living(state)) {
    const pick = p.role === "mafia" ? state.night.kill[p.id] : undefined;
    if (pick && find(state, pick)?.alive) counts.set(pick, (counts.get(pick) ?? 0) + 1);
  }
  const top = Math.max(0, ...counts.values());
  const tied = [...counts].filter(([, c]) => c === top).map(([id]) => id);
  const targetId = tied.length ? tied[rng(tied.length)] : null;
  const target = targetId ? find(state, targetId) : undefined;

  if (target && target.id !== state.night.save) {
    target.alive = false;
    log(state, "death", `${target.name} did not survive the night. They were ${article(target.role)}${roleLabel(target.role)}.`);
  } else if (target) {
    log(state, "calm", "The Mafia struck in the night, but the Doctor got there in time. Nobody died.");
  } else {
    log(state, "calm", "A quiet night. Nobody died.");
  }
  state.lastSave = state.night.save;

  const winner = winnerOf(state);
  if (winner) return finish(state, winner);
  state.phase = "day";
  state.phaseStartedAt = now;
  state.phaseEndsAt = now + MAFIA_DAY_MS;
  state.ready = [];
  state.votes = {};
}

// ---------- Day and the vote ----------

export function mafiaReady(state: MafiaState, userId: string) {
  const player = mustBePlaying(state, userId, "day");
  if (!state.ready.includes(player.id)) state.ready.push(player.id);
}

// The host cutting the discussion short.
export function mafiaCallVote(state: MafiaState, now: number) {
  if (state.phase !== "day") throw new MafiaError("There's no discussion to end right now.");
  beginVote(state, now);
}

function beginVote(state: MafiaState, now: number) {
  state.phase = "vote";
  state.phaseStartedAt = now;
  state.phaseEndsAt = now + MAFIA_VOTE_MS;
  state.votes = {};
}

export function mafiaVote(state: MafiaState, userId: string, targetId: string) {
  const player = mustBePlaying(state, userId, "vote");
  if (state.votes[player.id]) throw new MafiaError("You've already voted.");
  if (targetId !== MAFIA_SKIP) {
    if (targetId === player.id) throw new MafiaError("You can't vote for yourself.");
    if (!find(state, targetId)?.alive) throw new MafiaError("You can't vote for that player.");
  }
  state.votes[player.id] = targetId;
}

function resolveVote(state: MafiaState, now: number) {
  const counts = new Map<string, number>();
  for (const p of living(state)) {
    const v = state.votes[p.id];
    if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  const tally = ranked.map(([id, votes]) => ({ name: id === MAFIA_SKIP ? "Skip" : nameOf(state, id), votes }));
  const [first, second] = ranked;
  const out = first && first[0] !== MAFIA_SKIP && (!second || second[1] < first[1]) ? find(state, first[0]) : undefined;

  if (!out) {
    log(state, "vote", ranked.length === 0 ? "Nobody voted, so nobody was voted out." : "The town couldn't agree. Nobody was voted out.", tally);
  } else {
    out.alive = false;
    log(state, "vote", `${out.name} was voted out. They were ${article(out.role)}${roleLabel(out.role)}.`, tally);
    if (out.role === "jester") return finish(state, "jester");
  }
  const winner = winnerOf(state);
  if (winner) return finish(state, winner);
  state.round += 1;
  log(state, "night", `Night ${state.round} falls.`);
  beginNight(state, now);
}

// ---------- Winning ----------

function winnerOf(state: MafiaState): MafiaWinner | null {
  const alive = living(state);
  const mafia = alive.filter((p) => p.role === "mafia").length;
  if (mafia === 0) return "town";
  return mafia >= alive.length - mafia ? "mafia" : null;
}

function finish(state: MafiaState, winner: MafiaWinner | null, text?: string) {
  state.phase = "ended";
  state.phaseEndsAt = null;
  state.winner = winner;
  const jester = state.players.find((p) => p.role === "jester");
  log(
    state,
    "end",
    text ??
      (winner === "town"
        ? "The last of the Mafia is gone. The town wins."
        : winner === "mafia"
          ? "The Mafia now run the town. The Mafia win."
          : `${jester?.name ?? "The Jester"} wanted exactly that. The Jester wins alone.`),
  );
}

// Moves the game on when a phase's clock has run out or everyone has
// acted. Returns true if anything changed. Called before every read and
// write, so no timer has to run anywhere.
export function advanceMafia(state: MafiaState, now: number, rng: Rng): boolean {
  let changed = false;
  for (let guard = 0; guard < 4; guard++) {
    const due = state.phaseEndsAt !== null && now >= state.phaseEndsAt;
    if (state.phase === "night") {
      const actors = living(state).filter((p) => nightAction(p));
      const allIn = actors.every((p) => nightPick(state, p)) && now - state.phaseStartedAt >= MAFIA_NIGHT_MIN_MS;
      if (!due && !allIn) break;
      resolveNight(state, now, rng);
    } else if (state.phase === "day") {
      const alive = living(state);
      const ready = alive.filter((p) => state.ready.includes(p.id)).length;
      if (!due && ready * 2 <= alive.length) break;
      beginVote(state, now);
    } else if (state.phase === "vote") {
      if (!due && !living(state).every((p) => state.votes[p.id])) break;
      resolveVote(state, now);
    } else break;
    changed = true;
  }
  return changed;
}

// ---------- Chat ----------

function writable(state: MafiaState, player: MafiaPlayer | undefined): MafiaChannel[] {
  if (!player) return [];
  if (state.phase === "lobby" || state.phase === "ended") return ["table"];
  if (!player.alive) return ["ghost"];
  const channels: MafiaChannel[] = [];
  // At night the town's eyes are closed: no talking at the table.
  if (state.phase !== "night") channels.push("table");
  if (player.role === "mafia") channels.push("mafia");
  return channels;
}

function readable(state: MafiaState, player: MafiaPlayer | undefined, channel: MafiaChannel): boolean {
  if (channel === "table" || state.phase === "ended") return true;
  if (!player || state.phase === "lobby") return false;
  // The dead watch everything; the Mafia's channel is theirs.
  return !player.alive || (channel === "mafia" && player.role === "mafia");
}

export function mafiaSay(state: MafiaState, userId: string, channel: MafiaChannel, raw: string, now: number) {
  const player = find(state, userId);
  if (!player) throw new MafiaError("You aren't at this table.");
  const text = raw.trim().slice(0, MAFIA_CHAT_MAX);
  if (!text) throw new MafiaError("Type a message first.");
  if (!writable(state, player).includes(channel)) throw new MafiaError("You can't talk there right now.");
  state.chat.push({ id: ++state.seq, channel, from: player.id, name: player.name, text, at: now });
  if (state.chat.length > CHAT_KEEP) state.chat = state.chat.slice(-CHAT_KEEP);
}

// ---------- One player's view ----------

export function mafiaView(
  state: MafiaState,
  table: { code: string; rev: number; hostId: string },
  viewerId: string,
  now: number,
): MafiaView {
  const me = find(state, viewerId);
  const over = state.phase === "ended";
  // The dead see every card; so does everyone once it's over. The living
  // see their own, their fellow Mafia's, and the cards of the dead.
  const knows = (p: MafiaPlayer) =>
    over || (!!me && (p.id === me.id || !p.alive || !me.alive || (me.role === "mafia" && p.role === "mafia")));

  let night: MafiaNightView | null = null;
  if (me && state.phase === "night") {
    const action = nightAction(me);
    const target = nightPick(state, me);
    night = {
      action,
      targets: nightTargets(state, me),
      target,
      canChange: action !== "check" || !target,
      mafiaPicks:
        me.role === "mafia" || !me.alive
          ? Object.entries(state.night.kill).map(([id, t]) => ({ id, target: t }))
          : [],
    };
  }

  return {
    code: table.code,
    capacity: state.capacity ?? MAFIA_DEFAULT_CAPACITY,
    rev: table.rev,
    phase: state.phase,
    round: state.round,
    hostId: table.hostId,
    youId: viewerId,
    joined: !!me,
    now,
    phaseStartedAt: state.phaseStartedAt,
    phaseEndsAt: state.phaseEndsAt,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      alive: p.alive,
      role: p.role && knows(p) ? p.role : null,
      done: p.alive && (state.phase === "vote" ? !!state.votes[p.id] : state.phase === "day" ? state.ready.includes(p.id) : false),
    })),
    you: me ? { role: me.role, alive: me.alive } : null,
    night,
    checks: over || (me && (me.role === "detective" || !me.alive)) ? state.checks : [],
    yourVote: me && state.phase === "vote" ? (state.votes[me.id] ?? null) : null,
    events: me || over ? state.events : [],
    chat: me ? state.chat.filter((m) => readable(state, me, m.channel)) : [],
    canWrite: writable(state, me),
    winner: state.winner,
  };
}
