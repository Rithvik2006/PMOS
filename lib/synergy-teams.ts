import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type SynergyTeamOption = { id: string; label: string };

type TeamRow = {
  id: string;
  team_leader: { full_name: string } | null;
  department: { name: string } | null;
  team_building: { team_name: string | null } | { team_name: string | null }[] | null;
};

// Every active team as "Team Leader · Team Name · Department", for picking
// which team a Synergy Meet was held with. A Senior Manager's own access
// only covers their own team, so this reads with the service-role client —
// but returns just the three display names, never anything else about the
// team. The "Team Name" is the one set on the Team Building page; teams that
// haven't set one are listed without that part.
export async function getSynergyTeamOptions(): Promise<SynergyTeamOption[]> {
  const { data } = await createAdminClient()
    .from("teams")
    .select(
      "id, team_leader:users!teams_team_leader_id_fkey(full_name), department:departments!teams_department_id_fkey(name), team_building(team_name)",
    )
    .eq("is_active", true);

  return ((data ?? []) as unknown as TeamRow[])
    .map((t) => {
      const building = Array.isArray(t.team_building) ? t.team_building[0] : t.team_building;
      const teamName = building?.team_name?.trim() || null;
      return {
        id: t.id,
        department: t.department?.name ?? "",
        leader: t.team_leader?.full_name ?? "",
        label: [t.team_leader?.full_name, teamName, t.department?.name].filter(Boolean).join(" · "),
      };
    })
    .sort((a, b) => a.department.localeCompare(b.department) || a.leader.localeCompare(b.leader))
    .map(({ id, label }) => ({ id, label }));
}
