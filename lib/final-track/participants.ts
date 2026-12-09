import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Participant } from "./model";

// Keep this directory server-side. Use the team roster as the canonical JM
// record so a linked login cannot appear as a second recipient.
export async function listFinalTrackParticipants(includeInactive = false): Promise<Participant[]> {
  const supabase = createAdminClient();
  const memberQuery = supabase.from("team_members").select("id, full_name, team_id");
  const userQuery = supabase.from("users").select("id, full_name, department_id, avatar_url").is("team_member_id", null);
  if (!includeInactive) {
    memberQuery.eq("is_active", true);
    userQuery.eq("is_active", true);
  }
  const [members, users, teams, departments, buildings] = await Promise.all([
    memberQuery,
    userQuery,
    supabase.from("teams").select("id, name, department_id, team_leader_id, is_active, leader:users!teams_team_leader_id_fkey(full_name)").order("is_active", { ascending: false }).order("id"),
    supabase.from("departments").select("id, name"),
    supabase.from("team_building").select("team_id, team_name, team_picture_url"),
  ]);
  if (members.error || users.error || teams.error || departments.error || buildings.error) throw new Error("Could not load campaign participants.");
  const buildingByTeam = new Map(buildings.data.map((row) => [row.team_id, row]));
  const teamById = new Map(teams.data.map((team) => [team.id, team]));
  type TeamRow = NonNullable<typeof teams.data>[number];
  const teamByLeader = new Map<string, TeamRow>();
  for (const team of teams.data) if (!teamByLeader.has(team.team_leader_id)) teamByLeader.set(team.team_leader_id, team);
  const departmentName = new Map(departments.data.map(({ id, name }) => [id, name]));
  function affiliation(departmentId: string | null, team?: TeamRow) {
    const building = team && buildingByTeam.get(team.id);
    return {
      departmentId,
      department: departmentName.get(departmentId ?? "") ?? null,
      team: team ? {
        id: team.id,
        name: building?.team_name || team.name || `${team.leader?.full_name ?? "Unnamed"}’s Team`,
        photoUrl: building?.team_picture_url ?? null,
      } : null,
    };
  }
  return [
    ...members.data.map((row) => {
      const team = teamById.get(row.team_id);
      return { id: `member:${row.id}`, name: row.full_name, ...affiliation(team?.department_id ?? null, team) };
    }),
    ...users.data.map((row) => ({
      id: `user:${row.id}`, name: row.full_name, photoUrl: row.avatar_url,
      ...affiliation(row.department_id, teamByLeader.get(row.id)),
    })),
  ].sort((a, b) => a.name.localeCompare(b.name));
}
