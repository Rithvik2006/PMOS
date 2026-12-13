import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Who's who on a game leaderboard: display name, role and team for each
// player. Read with the service role because a Junior Manager's own RLS
// scope doesn't cover everyone on the board — only names, roles and team
// labels are returned, never anything else about a person.

export type Player = {
  id: string;
  name: string;
  role: string;
  teamId: string | null;
  teamLabel: string | null;
  // True for the Senior Manager who leads their team.
  isTeamLeader: boolean;
  hidden: boolean;
};

export type TeamInfo = { id: string; label: string; leaderId: string; leaderName: string };

const chunk = <T,>(items: T[], size = 150) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size));

export async function loadPlayers(userIds: string[], guest: boolean): Promise<{ players: Map<string, Player>; teams: Map<string, TeamInfo> }> {
  const admin = createAdminClient();
  const ids = [...new Set(userIds)];
  const settingsQuery = Promise.all(
    chunk(ids).map((c) => admin.from("game_settings").select("user_id, hide_from_leaderboards").in("user_id", c)),
  ).then((rs) => new Set(rs.flatMap((r) => (r.data ?? []).filter((s) => s.hide_from_leaderboards).map((s) => s.user_id))));

  if (guest) {
    const [rows, hidden] = await Promise.all([
      Promise.all(chunk(ids).map((c) => admin.from("game_players").select("id, display_name").is("member_id", null).in("id", c))),
      settingsQuery,
    ]);
    const players = new Map<string, Player>();
    for (const { data } of rows) {
      for (const row of data ?? []) {
        if (!row.display_name) continue;
        players.set(row.id, {
          id: row.id,
          name: row.display_name,
          role: "guest",
          teamId: null,
          teamLabel: null,
          isTeamLeader: false,
          hidden: hidden.has(row.id),
        });
      }
    }
    return { players, teams: new Map() };
  }

  const users = (
    await Promise.all(
      chunk(ids).map((c) => admin.from("users").select("id, full_name, role, team_member_id, is_active").in("id", c)),
    )
  ).flatMap((r) => r.data ?? []);
  const memberIds = users.map((u) => u.team_member_id).filter((id): id is string => !!id);
  const [members, ledTeams, hidden] = await Promise.all([
    Promise.all(chunk(memberIds).map((c) => admin.from("team_members").select("id, team_id").in("id", c))).then((rs) =>
      rs.flatMap((r) => r.data ?? []),
    ),
    Promise.all(chunk(ids).map((c) => admin.from("teams").select("id, team_leader_id").in("team_leader_id", c).eq("is_active", true))).then(
      (rs) => rs.flatMap((r) => r.data ?? []),
    ),
    settingsQuery,
  ]);
  const teamOfMember = new Map(members.map((m) => [m.id, m.team_id]));
  const teamLedBy = new Map(ledTeams.map((t) => [t.team_leader_id, t.id]));

  const teamIds = [
    ...new Set([...users.map((u) => (u.team_member_id ? teamOfMember.get(u.team_member_id) : teamLedBy.get(u.id)))].filter(
      (id): id is string => !!id,
    )),
  ];
  const teams = await loadTeams(teamIds);

  const players = new Map<string, Player>();
  for (const u of users) {
    if (!u.is_active) continue;
    const teamId = (u.team_member_id ? teamOfMember.get(u.team_member_id) : teamLedBy.get(u.id)) ?? null;
    players.set(u.id, {
      id: u.id,
      name: u.full_name,
      role: u.role,
      teamId,
      teamLabel: teamId ? (teams.get(teamId)?.label ?? null) : null,
      isTeamLeader: !u.team_member_id && teamLedBy.has(u.id),
      hidden: hidden.has(u.id),
    });
  }
  return { players, teams };
}

// Team labels the way the rest of TEA shows them: the team's chosen name,
// else "<Leader>'s team".
export async function loadTeams(teamIds: string[]): Promise<Map<string, TeamInfo>> {
  if (teamIds.length === 0) return new Map();
  const admin = createAdminClient();
  const rows = (
    await Promise.all(
      chunk(teamIds).map((c) =>
        admin
          .from("teams")
          .select("id, name, team_leader_id, leader:users!teams_team_leader_id_fkey(full_name), team_building(team_name)")
          .in("id", c),
      ),
    )
  ).flatMap((r) => (r.data ?? []) as unknown as {
    id: string;
    name: string | null;
    team_leader_id: string;
    leader: { full_name: string } | null;
    team_building: { team_name: string | null } | { team_name: string | null }[] | null;
  }[]);
  return new Map(
    rows.map((t) => {
      const building = Array.isArray(t.team_building) ? t.team_building[0] : t.team_building;
      const leaderName = t.leader?.full_name ?? "—";
      return [
        t.id,
        { id: t.id, label: building?.team_name?.trim() || t.name?.trim() || `${leaderName}'s team`, leaderId: t.team_leader_id, leaderName },
      ];
    }),
  );
}

// The viewer's own team (as a Junior Manager in it, or the SM leading it).
export async function viewerTeamId(user: { id: string; team_member_id: string | null }): Promise<string | null> {
  const admin = createAdminClient();
  if (user.team_member_id) {
    const { data } = await admin.from("team_members").select("team_id").eq("id", user.team_member_id).maybeSingle();
    return data?.team_id ?? null;
  }
  const { data } = await admin.from("teams").select("id").eq("team_leader_id", user.id).eq("is_active", true).maybeSingle();
  return data?.id ?? null;
}
