import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { istToday, istWeekStart } from "@/lib/games/ist";
import { addDays, aiesecdlePoints, streaks } from "@/lib/games/aiesecdle";
import { deepCutsLegacyScore } from "@/lib/games/deep-cuts";
import { loadPlayers, loadTeams, viewerTeamId, type Player } from "@/lib/games/players";
import type { GamePlayer } from "@/lib/games/session";

// Leaderboards for the games page. Built on the server from every player's
// rows (service role), then trimmed to names/teams. Players who opted out
// are left out — except that you always see your own row, marked hidden.

export type BoardRow = {
  userId: string;
  name: string;
  teamLabel: string | null;
  isTeamLeader: boolean;
  isYou: boolean;
  hidden: boolean;
  value: number;
  detail?: string;
};

const LIMIT = 50;

function rank<T extends { value: number }>(rows: T[], tiebreak?: (a: T, b: T) => number): T[] {
  return [...rows].sort((a, b) => b.value - a.value || (tiebreak ? tiebreak(a, b) : 0));
}

function visible(player: Player | undefined, viewerId: string): player is Player {
  return !!player && (!player.hidden || player.id === viewerId);
}

function toRow(p: Player, viewerId: string, value: number, detail?: string): BoardRow {
  return {
    userId: p.id,
    name: p.name,
    teamLabel: p.teamLabel,
    isTeamLeader: p.isTeamLeader,
    isYou: p.id === viewerId,
    hidden: p.hidden,
    value,
    detail,
  };
}

// Top N, plus the viewer's own row if they're further down.
function topWithYou(rows: BoardRow[]): (BoardRow & { position: number })[] {
  const ranked = rows.map((r, i) => ({ ...r, position: i + 1 }));
  const top = ranked.slice(0, LIMIT);
  const you = ranked.find((r) => r.isYou);
  return you && you.position > LIMIT ? [...top, you] : top;
}

// ---------- AIESEC Runner ----------

export type TeamBattle = {
  teamId: string;
  label: string;
  leaderName: string;
  smBest: number | null;
  topJm: { name: string; score: number } | null;
  jmsAheadOfSm: number;
  jmsPlayed: number;
};

export type RunnerBoards = {
  weekly: (BoardRow & { position: number })[];
  allTime: (BoardRow & { position: number })[];
  myBestAllTime: number;
  myBestWeek: number;
  // The viewer's team: everyone who's played, with this week's and their
  // all-time best. Null when the viewer isn't on a team.
  myTeam: {
    label: string;
    leaderName: string;
    rows: (BoardRow & { position: number; week: number })[];
    smBest: number | null;
  } | null;
  teams: TeamBattle[];
};

export async function runnerBoards(viewer: GamePlayer): Promise<RunnerBoards> {
  const admin = createAdminClient();
  const week = istWeekStart();
  const [{ data: weekly }, { data: allTime }, myTeamId] = await Promise.all([
    admin.rpc("runner_bests", { p_since: week.iso, p_guest: viewer.guest }),
    admin.rpc("runner_bests", { p_since: null, p_guest: viewer.guest }),
    viewer.guest ? null : viewerTeamId(viewer),
  ]);
  const weekBest = new Map((weekly ?? []).map((r) => [r.user_id, r.best]));
  const allBest = new Map((allTime ?? []).map((r) => [r.user_id, r.best]));
  const { players, teams } = await loadPlayers([...allBest.keys(), viewer.id], viewer.guest);

  const board = (bests: Map<string, number>) =>
    topWithYou(
      rank(
        [...bests.entries()].map(([id, best]) => ({ id, best, p: players.get(id) })).filter((r) => visible(r.p, viewer.id)).map((r) => toRow(r.p!, viewer.id, r.best)),
      ),
    );

  // Team battles: each team's SM against its Junior Managers (all time).
  const byTeam = new Map<string, Player[]>();
  for (const p of players.values()) {
    if (!p.teamId || !allBest.has(p.id)) continue;
    byTeam.set(p.teamId, [...(byTeam.get(p.teamId) ?? []), p]);
  }
  const battles: TeamBattle[] = [];
  for (const [teamId, members] of byTeam) {
    const team = teams.get(teamId);
    if (!team) continue;
    const sm = members.find((m) => m.isTeamLeader);
    const smBest = sm ? (allBest.get(sm.id) ?? null) : null;
    const jms = members.filter((m) => !m.isTeamLeader);
    const shownJms = jms.filter((m) => visible(m, viewer.id)).sort((a, b) => allBest.get(b.id)! - allBest.get(a.id)!);
    battles.push({
      teamId,
      label: team.label,
      leaderName: team.leaderName,
      smBest: sm && visible(sm, viewer.id) ? smBest : null,
      topJm: shownJms[0] ? { name: shownJms[0].name, score: allBest.get(shownJms[0].id)! } : null,
      jmsAheadOfSm: smBest === null ? 0 : jms.filter((m) => allBest.get(m.id)! > smBest).length,
      jmsPlayed: jms.length,
    });
  }
  battles.sort((a, b) => Math.max(b.smBest ?? 0, b.topJm?.score ?? 0) - Math.max(a.smBest ?? 0, a.topJm?.score ?? 0));

  let myTeam: RunnerBoards["myTeam"] = null;
  if (myTeamId) {
    const team = teams.get(myTeamId) ?? (await loadTeams([myTeamId])).get(myTeamId);
    if (team) {
      const members = (byTeam.get(myTeamId) ?? []).filter((m) => visible(m, viewer.id));
      const ranked = rank(members.map((m) => ({ ...toRow(m, viewer.id, allBest.get(m.id)!), week: weekBest.get(m.id) ?? 0 })));
      const sm = (byTeam.get(myTeamId) ?? []).find((m) => m.isTeamLeader);
      myTeam = {
        label: team.label,
        leaderName: team.leaderName,
        rows: ranked.map((r, i) => ({ ...r, position: i + 1 })),
        smBest: sm ? (allBest.get(sm.id) ?? null) : null,
      };
    }
  }

  return {
    weekly: board(weekBest),
    allTime: board(allBest),
    myBestAllTime: allBest.get(viewer.id) ?? 0,
    myBestWeek: weekBest.get(viewer.id) ?? 0,
    myTeam,
    teams: battles,
  };
}

// ---------- AIESECdle ----------

export type AiesecdleBoards = {
  today: (BoardRow & { position: number })[];
  todayPlayers: number;
  week: (BoardRow & { position: number })[];
  streaks: (BoardRow & { position: number })[];
  my: { current: number; best: number; played: number; won: number; distribution: number[] };
};

type PlayRow = { user_id: string; puzzle_date: string; guesses: string[]; solved: boolean; finished_at: string | null };

export async function aiesecdleBoards({ id: viewerId, guest }: GamePlayer): Promise<AiesecdleBoards> {
  const admin = createAdminClient();
  const today = istToday();
  const weekStart = istWeekStart().date;
  // A year of finished games is plenty for streaks.
  const since = addDays(today, -366);
  const plays: PlayRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await admin
      .from("aiesecdle_plays")
      .select("user_id, puzzle_date, guesses, solved, finished_at, game_players!inner()")
      .filter("game_players.member_id", guest ? "is" : "not.is", null)
      .gte("puzzle_date", since)
      .not("finished_at", "is", null)
      .order("puzzle_date")
      .order("user_id")
      .range(from, from + 999);
    plays.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const { players } = await loadPlayers([...plays.map((p) => p.user_id), viewerId], guest);

  // Today: solvers by fewest guesses, then who finished first.
  const todays = plays.filter((p) => p.puzzle_date === today);
  const todayRows = todays
    .filter((p) => p.solved)
    .map((p) => ({ p, player: players.get(p.user_id) }))
    .filter((r) => visible(r.player, viewerId))
    .sort((a, b) => a.p.guesses.length - b.p.guesses.length || a.p.finished_at!.localeCompare(b.p.finished_at!))
    .map((r) => toRow(r.player!, viewerId, r.p.guesses.length, `${r.p.guesses.length}/6`));

  // This week: points for every solved day (6 for one guess ... 1 for six).
  const weekPoints = new Map<string, { points: number; solved: number }>();
  for (const p of plays) {
    if (p.puzzle_date < weekStart) continue;
    const w = weekPoints.get(p.user_id) ?? { points: 0, solved: 0 };
    w.points += aiesecdlePoints(p.solved, p.guesses.length);
    if (p.solved) w.solved += 1;
    weekPoints.set(p.user_id, w);
  }
  const weekRows = rank(
    [...weekPoints.entries()]
      .map(([id, w]) => ({ w, player: players.get(id) }))
      .filter((r) => visible(r.player, viewerId) && r.w.points > 0)
      .map((r) => toRow(r.player!, viewerId, r.w.points, `${r.w.solved} solved`)),
  );

  // Streaks: consecutive days solved.
  const solvedDates = new Map<string, string[]>();
  for (const p of plays) if (p.solved) solvedDates.set(p.user_id, [...(solvedDates.get(p.user_id) ?? []), p.puzzle_date]);
  const streakRows = rank(
    [...solvedDates.entries()]
      .map(([id, dates]) => ({ s: streaks(dates, today), player: players.get(id) }))
      .filter((r) => visible(r.player, viewerId) && r.s.current > 0)
      .map((r) => ({ ...toRow(r.player!, viewerId, r.s.current, `best ${r.s.best}`), best: r.s.best })),
    (a, b) => b.best - a.best,
  );

  const mine = plays.filter((p) => p.user_id === viewerId);
  const distribution = Array.from({ length: 6 }, (_, i) => mine.filter((p) => p.solved && p.guesses.length === i + 1).length);
  return {
    today: topWithYou(todayRows),
    todayPlayers: todays.length,
    week: topWithYou(weekRows),
    streaks: topWithYou(streakRows),
    my: { ...streaks(solvedDates.get(viewerId) ?? [], today), played: mine.length, won: mine.filter((p) => p.solved).length, distribution },
  };
}

// ---------- AIESEC Deep Cuts ----------

export type DeepCutsBoards = {
  today: (BoardRow & { position: number })[];
  todayPlayers: number;
  week: (BoardRow & { position: number })[];
  streaks: (BoardRow & { position: number })[];
  my: { current: number; best: number; played: number; bestScore: number; average: number };
};

type DeepCutsPlayRow = { user_id: string; puzzle_date: string; score: number; finished_at: string | null };

export async function deepCutsBoards({ id: viewerId, guest }: GamePlayer): Promise<DeepCutsBoards> {
  const admin = createAdminClient();
  const today = istToday();
  const weekStart = istWeekStart().date;
  // A year of finished games is plenty for streaks.
  const since = addDays(today, -366);
  const plays: DeepCutsPlayRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await admin
      .from("deep_cuts_plays")
      .select("user_id, puzzle_date, score, rev, finished_at, game_players!inner()")
      .filter("game_players.member_id", guest ? "is" : "not.is", null)
      .gte("puzzle_date", since)
      .not("finished_at", "is", null)
      .order("puzzle_date")
      .order("user_id")
      .range(from, from + 999);
    // rev 0 is a play from before the tap-and-bank rules, scored out of 250.
    plays.push(...(data ?? []).map((p) => (p.rev === 0 ? { ...p, score: deepCutsLegacyScore(p.score) } : p)));
    if (!data || data.length < 1000) break;
  }
  const { players } = await loadPlayers([...plays.map((p) => p.user_id), viewerId], guest);

  // Today: highest score, then who finished first.
  const todays = plays.filter((p) => p.puzzle_date === today);
  const todayRows = todays
    .map((p) => ({ p, player: players.get(p.user_id) }))
    .filter((r) => visible(r.player, viewerId))
    .sort((a, b) => b.p.score - a.p.score || a.p.finished_at!.localeCompare(b.p.finished_at!))
    .map((r) => toRow(r.player!, viewerId, r.p.score));

  // This week: every day's score added up.
  const weekTotals = new Map<string, { points: number; days: number }>();
  for (const p of plays) {
    if (p.puzzle_date < weekStart) continue;
    const w = weekTotals.get(p.user_id) ?? { points: 0, days: 0 };
    w.points += p.score;
    w.days += 1;
    weekTotals.set(p.user_id, w);
  }
  const weekRows = rank(
    [...weekTotals.entries()]
      .map(([id, w]) => ({ w, player: players.get(id) }))
      .filter((r) => visible(r.player, viewerId))
      .map((r) => toRow(r.player!, viewerId, r.w.points, `${r.w.days} ${r.w.days === 1 ? "day" : "days"} played`)),
  );

  // Streaks: consecutive days played to the end.
  const playedDates = new Map<string, string[]>();
  for (const p of plays) playedDates.set(p.user_id, [...(playedDates.get(p.user_id) ?? []), p.puzzle_date]);
  const streakRows = rank(
    [...playedDates.entries()]
      .map(([id, dates]) => ({ s: streaks(dates, today), player: players.get(id) }))
      .filter((r) => visible(r.player, viewerId) && r.s.current > 0)
      .map((r) => ({ ...toRow(r.player!, viewerId, r.s.current, `best ${r.s.best}`), best: r.s.best })),
    (a, b) => b.best - a.best,
  );

  const mine = plays.filter((p) => p.user_id === viewerId);
  return {
    today: topWithYou(todayRows),
    todayPlayers: todays.length,
    week: topWithYou(weekRows),
    streaks: topWithYou(streakRows),
    my: {
      ...streaks(playedDates.get(viewerId) ?? [], today),
      played: mine.length,
      bestScore: Math.max(0, ...mine.map((p) => p.score)),
      average: mine.length ? Math.round(mine.reduce((sum, p) => sum + p.score, 0) / mine.length) : 0,
    },
  };
}
