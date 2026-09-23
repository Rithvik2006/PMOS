import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function TeamTrackerPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "senior_manager") redirect("/dashboard");

  const supabase = await createClient();

  const teamsQuery = supabase
    .from("teams")
    .select(
      "*, team_leader:users!teams_team_leader_id_fkey(full_name), department:departments!teams_department_id_fkey(name)",
    );
  const { data: teams } =
    user.role === "vice_president" && user.departmentIds.length > 0 && !isOrgManager(user)
      ? await teamsQuery.in("department_id", user.departmentIds).order("created_at")
      : await teamsQuery.order("created_at");

  const teamIds = (teams ?? []).map((t) => t.id);
  const { data: members } =
    teamIds.length > 0
      ? await supabase.from("team_members").select("id, team_id").in("team_id", teamIds).eq("is_active", true)
      : { data: [] as { id: string; team_id: string }[] };

  const memberCountByTeam = new Map<string, number>();
  for (const m of members ?? []) {
    memberCountByTeam.set(m.team_id, (memberCountByTeam.get(m.team_id) ?? 0) + 1);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Team Tracker</h1>
        <p className="text-muted-foreground">
          {teams?.length ?? 0} team{teams?.length === 1 ? "" : "s"} — click a Team Leader to view their full
          Team Dashboard
        </p>
      </div>

      <Card>
        <CardContent className="p-0">
          {!teams || teams.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No teams found.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Team Leader</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Junior Managers</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {teams.map((team) => (
                  <TableRow key={team.id}>
                    <TableCell>
                      <Link href={`/team-tracker/${team.id}`} prefetch={false} className="font-medium text-primary underline">
                        {team.team_leader?.full_name}
                      </Link>
                    </TableCell>
                    <TableCell>{team.department?.name}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{memberCountByTeam.get(team.id) ?? 0}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
