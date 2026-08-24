import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { Tables } from "@/lib/types/database.types";

export default async function VpDepartmentPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "vice_president" || user.departmentIds.length === 0) redirect("/dashboard");

  const departmentIds = user.departmentIds;
  const supabase = await createClient();

  const { data: seniorManagers } = await supabase
    .from("users")
    .select("*")
    .eq("role", "senior_manager")
    .in("department_id", departmentIds)
    .order("full_name");

  const { data: teams } = await supabase
    .from("teams")
    .select("*")
    .in("department_id", departmentIds);

  const teamIds = (teams ?? []).map((t) => t.id);
  const { data: members } =
    teamIds.length > 0
      ? await supabase.from("team_members").select("*").in("team_id", teamIds).eq("is_active", true)
      : { data: [] as Tables<"team_members">[] };

  const teamByLeaderId = new Map((teams ?? []).map((t) => [t.team_leader_id, t]));
  const membersByTeamId = new Map<string, Tables<"team_members">[]>();
  for (const m of members ?? []) {
    const list = membersByTeamId.get(m.team_id) ?? [];
    list.push(m);
    membersByTeamId.set(m.team_id, list);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {user.departments.map((d) => d.name).join(", ")}
        </h1>
        <p className="text-muted-foreground">
          {seniorManagers?.length ?? 0} Senior Manager{seniorManagers?.length === 1 ? "" : "s"} in
          your department{user.departments.length === 1 ? "" : "s"}
        </p>
      </div>

      {!seniorManagers || seniorManagers.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            No Senior Managers have been assigned to your department yet.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {seniorManagers.map((sm) => {
            const team = teamByLeaderId.get(sm.id);
            const activeMembers = team ? (membersByTeamId.get(team.id) ?? []) : [];
            return (
              <Card key={sm.id}>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span>{sm.full_name}</span>
                    <Badge variant="outline">{activeMembers.length} JMs</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {activeMembers.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No Junior Managers assigned yet.
                    </p>
                  ) : (
                    <ul className="space-y-1 text-sm">
                      {activeMembers.map((m) => (
                        <li key={m.id} className="flex items-center justify-between">
                          <span>{m.full_name}</span>
                          <Badge variant="secondary" className="capitalize">
                            {m.membership_status}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
