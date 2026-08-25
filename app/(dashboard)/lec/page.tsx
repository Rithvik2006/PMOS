import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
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
import { LecCheckbox } from "./lec-checkbox";
import { LecOverrideDialog } from "./lec-override-dialog";
import { isOrgManager } from "@/lib/auth/guards";
import type { Tables } from "@/lib/types/database.types";

export default async function LecImplementationPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const supabase = await createClient();

  if (user.role === "senior_manager") {
    if (!user.department_id) redirect("/dashboard");

    const [{ data: team }, { data: phases }] = await Promise.all([
      supabase.from("teams").select("id").eq("team_leader_id", user.id).single(),
      supabase
        .from("lec_phases")
        .select("*")
        .eq("department_id", user.department_id)
        .eq("is_active", true)
        .order("phase_order"),
    ]);

    const { data: implementation } = team
      ? await supabase.from("lec_implementation").select("*").eq("team_id", team.id)
      : { data: [] as Tables<"lec_implementation">[] };

    const implByPhase = new Map((implementation ?? []).map((i) => [i.lec_phase_id, i]));

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">LEC Implementation</h1>
          <p className="text-muted-foreground">
            Read the instructions on{" "}
            <a href="/lec-phases" className="underline">
              LEC Phases
            </a>{" "}
            and tick each phase off as you implement it with your team.
          </p>
        </div>
        <Card>
          <CardContent className="p-0">
            {!phases || phases.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">
                No LEC phases configured for your department yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12"></TableHead>
                    <TableHead>Phase</TableHead>
                    <TableHead>Completed</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {phases.map((phase) => {
                    const impl = implByPhase.get(phase.id);
                    return (
                      <TableRow key={phase.id}>
                        <TableCell>
                          <LecCheckbox lecPhaseId={phase.id} isCompleted={impl?.is_completed ?? false} />
                        </TableCell>
                        <TableCell className="font-medium">{phase.phase_name}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {impl?.completed_at ? new Date(impl.completed_at).toLocaleDateString() : "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // vice_president / pm_manager / lcp / administrator — org-wide/dept status matrix
  const teamsQuery = supabase.from("teams").select("*, team_leader:users!teams_team_leader_id_fkey(full_name)");
  const { data: teams } =
    user.role === "vice_president" && user.departmentIds.length > 0 && !isOrgManager(user)
      ? await teamsQuery.in("department_id", user.departmentIds)
      : await teamsQuery;

  const teamIds = (teams ?? []).map((t) => t.id);
  const { data: implementation } =
    teamIds.length > 0
      ? await supabase.from("lec_implementation").select("*").in("team_id", teamIds)
      : { data: [] as Tables<"lec_implementation">[] };

  const { data: phases } = await supabase.from("lec_phases").select("*").eq("is_active", true).order("phase_order");
  const phasesByDept = new Map<string, Tables<"lec_phases">[]>();
  for (const p of phases ?? []) {
    const list = phasesByDept.get(p.department_id) ?? [];
    list.push(p);
    phasesByDept.set(p.department_id, list);
  }

  const implByTeamAndPhase = new Map<string, Tables<"lec_implementation">>();
  for (const i of implementation ?? []) {
    implByTeamAndPhase.set(`${i.team_id}:${i.lec_phase_id}`, i);
  }

  const canOverride = isOrgManager(user);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">LEC Implementation</h1>
        <p className="text-muted-foreground">
          {canOverride
            ? "You can overwrite a Team Leader's entry with a reason"
            : "Read-only status per Team Leader"}
        </p>
      </div>

      {!teams || teams.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">No teams found.</CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {teams.map((team) => {
            const deptPhases = phasesByDept.get(team.department_id) ?? [];
            const completedCount = deptPhases.filter(
              (p) => implByTeamAndPhase.get(`${team.id}:${p.id}`)?.is_completed,
            ).length;
            return (
              <div key={team.id} className="space-y-2">
                <h2 className="flex items-center gap-2 text-lg font-medium">
                  {team.team_leader?.full_name}
                  <Badge variant="outline">
                    {completedCount}/{deptPhases.length} phases
                  </Badge>
                </h2>
                {deptPhases.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No LEC phases configured for this department.</p>
                ) : (
                  <Card>
                    <CardContent className="p-0">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Phase</TableHead>
                            <TableHead>Status</TableHead>
                            {canOverride && <TableHead className="text-right">Actions</TableHead>}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {deptPhases.map((phase) => {
                            const impl = implByTeamAndPhase.get(`${team.id}:${phase.id}`);
                            return (
                              <TableRow key={phase.id}>
                                <TableCell>{phase.phase_name}</TableCell>
                                <TableCell>
                                  <Badge variant={impl?.is_completed ? "default" : "outline"}>
                                    {impl?.is_completed ? "Completed" : "Not completed"}
                                  </Badge>
                                </TableCell>
                                {canOverride && (
                                  <TableCell className="text-right">
                                    <LecOverrideDialog
                                      teamId={team.id}
                                      lecPhaseId={phase.id}
                                      phaseName={phase.phase_name}
                                      isCompleted={impl?.is_completed ?? false}
                                      hasExisting={!!impl}
                                    />
                                  </TableCell>
                                )}
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </CardContent>
                  </Card>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
