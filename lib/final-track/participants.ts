import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Participant } from "./model";

// Call only after verifying management access. Use the team roster as the
// canonical JM record so a linked login can't appear as a second recipient.
export async function listFinalTrackParticipants(): Promise<Participant[]> {
  const supabase = createAdminClient();
  const [members, users, teams, departments] = await Promise.all([
    supabase.from("team_members").select("id, full_name, team_id").eq("is_active", true),
    supabase.from("users").select("id, full_name, department_id").eq("is_active", true).is("team_member_id", null),
    supabase.from("teams").select("id, department_id"),
    supabase.from("departments").select("id, name"),
  ]);
  if (members.error || users.error || teams.error || departments.error) throw new Error("Could not load campaign participants.");
  const teamDepartment = new Map(teams.data.map(({ id, department_id }) => [id, department_id]));
  const departmentName = new Map(departments.data.map(({ id, name }) => [id, name]));
  return [
    ...members.data.map((row) => ({
      id: `member:${row.id}`, name: row.full_name, department: departmentName.get(teamDepartment.get(row.team_id) ?? "") ?? null,
    })),
    ...users.data.map((row) => ({
      id: `user:${row.id}`, name: row.full_name, department: departmentName.get(row.department_id ?? "") ?? null,
    })),
  ].sort((a, b) => a.name.localeCompare(b.name));
}
