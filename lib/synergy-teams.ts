import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type SynergyTeamOption = { id: string; label: string; kind: "team" | "pm_manager" };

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
// haven't set one are listed without that part. Active PM Managers follow
// as "Name · PM Manager", since a Synergy Meet can be held with one too.
export async function getSynergyTeamOptions(): Promise<SynergyTeamOption[]> {
  const admin = createAdminClient();
  const [{ data }, { data: pmManagers }] = await Promise.all([
    admin
      .from("teams")
      .select(
        "id, team_leader:users!teams_team_leader_id_fkey(full_name), department:departments!teams_department_id_fkey(name), team_building(team_name)",
      )
      .eq("is_active", true),
    admin.from("users").select("id, full_name").eq("role", "pm_manager").eq("is_active", true).order("full_name"),
  ]);

  const teams = ((data ?? []) as unknown as TeamRow[])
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
    .map(({ id, label }) => ({ id, label, kind: "team" as const }));
  const pms = (pmManagers ?? []).map((u) => ({
    id: u.id,
    label: `${u.full_name} · PM Manager`,
    kind: "pm_manager" as const,
  }));
  return [...teams, ...pms];
}
