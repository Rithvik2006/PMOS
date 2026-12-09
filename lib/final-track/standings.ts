import "server-only";
import { isoToISTInputValue } from "@/lib/date";
import { rankTotals, type Award, type Participant, type Standing } from "./model";
import { listFinalTrackParticipants } from "./participants";

export type LeaderboardFilters = { from: string; to: string; department: string };
export type LeaderboardQuery = Partial<LeaderboardFilters> & { board?: string };
export type TrackLeaderboards = { members: Standing[]; teams: Standing[]; departments: Standing[] };

function parseDate(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : "";
}

function addScore(totals: Map<string, Omit<Standing, "rank">>, id: string, points: number, entry: Omit<Standing, "rank" | "points">) {
  const current = totals.get(id);
  if (current) current.points += points;
  else totals.set(id, { ...entry, points });
}

export async function buildTrackLeaderboards(
  awards: Award[],
  query: LeaderboardQuery,
) {
  const activeAwards = awards.filter((award) => !award.revoked);
  const needsAffiliations = activeAwards.some(({ participant }) => participant.team === undefined);
  const directory = needsAffiliations ? await listFinalTrackParticipants(true) : [];
  const byId = new Map(directory.map((participant) => [participant.id, participant]));

  function affiliation(participant: Participant): Participant {
    if (participant.team !== undefined) return participant;
    const current = byId.get(participant.id);
    if (!current) return participant;
    const sameDepartment = participant.department === current.department;
    return {
      ...participant,
      departmentId: sameDepartment ? current.departmentId : null,
      team: sameDepartment ? current.team : null,
      photoUrl: current.photoUrl,
    };
  }

  const departmentKey = (participant: Participant) => participant.departmentId ?? participant.department;
  const departmentOptions = new Map<string, string>();
  const entries = activeAwards.map((award) => {
    const participant = affiliation(award.participant);
    const key = departmentKey(participant);
    if (key && participant.department) departmentOptions.set(key, participant.department);
    return { ...award, participant };
  });
  const from = parseDate(query.from);
  const to = parseDate(query.to);
  const department = query.department && departmentOptions.has(query.department) ? query.department : "";
  const board: keyof TrackLeaderboards = query.board === "teams" || query.board === "departments" ? query.board : "members";
  const invalidRange = !!from && !!to && from > to;
  const members = new Map<string, Omit<Standing, "rank">>();
  const teams = new Map<string, Omit<Standing, "rank">>();
  const departments = new Map<string, Omit<Standing, "rank">>();

  for (const { participant, awardedAt, points } of entries) {
    if (invalidRange) break;
    const date = isoToISTInputValue(awardedAt).slice(0, 10);
    if ((from && date < from) || (to && date > to)) continue;
    const key = departmentKey(participant);
    if (department && key !== department) continue;
    addScore(members, participant.id, points, { name: participant.name, subtitle: participant.department, photoUrl: participant.photoUrl });
    if (participant.team) {
      addScore(teams, participant.team.id, points, { name: participant.team.name, subtitle: participant.department, photoUrl: participant.team.photoUrl });
    }
    if (key && participant.department) addScore(departments, key, points, { name: participant.department, subtitle: null });
  }

  return {
    filters: { from, to, department },
    invalidRange,
    board,
    departmentOptions: [...departmentOptions].map(([value, name]) => ({ value, name })).sort((a, b) => a.name.localeCompare(b.name)),
    leaderboards: { members: rankTotals(members), teams: rankTotals(teams), departments: rankTotals(departments) },
  };
}
