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
import { AssignHierarchyDialog } from "./assign-hierarchy-dialog";
import { OrgChart } from "./org-chart";
import { isOrgManager } from "@/lib/auth/guards";

export default async function HierarchyPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const canManage = isOrgManager(user);

  if (!canManage) redirect("/dashboard");

  const supabase = await createClient();

  const [{ data: seniorManagers }, { data: hierarchyRows }, { data: pmManagers }, { data: peopleManagementDept }] =
    await Promise.all([
      supabase
        .from("users")
        .select("*, department:departments!users_department_id_fkey(name)")
        .eq("role", "senior_manager")
        .eq("is_active", true)
        .order("full_name"),
      supabase.from("hierarchy").select("*, reports_to:users!hierarchy_reports_to_id_fkey(full_name)").is("effective_to", null),
      supabase.from("users").select("id, full_name").eq("role", "pm_manager").eq("is_active", true).order("full_name"),
      supabase.from("departments").select("id").eq("department_type", "people_management").maybeSingle(),
    ]);

  const { data: vpRows } = await supabase
    .from("users")
    .select("*")
    .eq("role", "vice_president")
    .eq("is_active", true);

  const vpIds = (vpRows ?? []).map((vp) => vp.id);
  const { data: extraDeptRows } =
    vpIds.length > 0
      ? await supabase.from("user_departments").select("user_id, department_id").in("user_id", vpIds)
      : { data: [] as { user_id: string; department_id: string }[] };
  const extraDeptIdsByVp = new Map<string, string[]>();
  for (const row of extraDeptRows ?? []) {
    extraDeptIdsByVp.set(row.user_id, [...(extraDeptIdsByVp.get(row.user_id) ?? []), row.department_id]);
  }
  const vicePresidents = (vpRows ?? []).map((vp) => ({
    ...vp,
    departmentIds: [...(vp.department_id ? [vp.department_id] : []), ...(extraDeptIdsByVp.get(vp.id) ?? [])],
  }));

  const currentReportsTo = new Map(
    (hierarchyRows ?? []).map((h) => [h.user_id, h]),
  );

  const smIds = (seniorManagers ?? []).map((sm) => sm.id);
  const { data: teams } =
    smIds.length > 0
      ? await supabase.from("teams").select("id, team_leader_id").in("team_leader_id", smIds)
      : { data: [] as { id: string; team_leader_id: string }[] };
  const teamIds = (teams ?? []).map((t) => t.id);
  const { data: members } =
    teamIds.length > 0
      ? await supabase.from("team_members").select("id, full_name, team_id").in("team_id", teamIds).eq("is_active", true).order("full_name")
      : { data: [] as { id: string; full_name: string; team_id: string }[] };

  const teamIdBySm = new Map((teams ?? []).map((t) => [t.team_leader_id, t.id]));
  const membersByTeam = new Map<string, { id: string; full_name: string }[]>();
  for (const m of members ?? []) {
    const list = membersByTeam.get(m.team_id) ?? [];
    list.push({ id: m.id, full_name: m.full_name });
    membersByTeam.set(m.team_id, list);
  }

  function smBranch(sm: NonNullable<typeof seniorManagers>[number]) {
    const teamId = teamIdBySm.get(sm.id);
    return {
      id: sm.id,
      full_name: sm.full_name,
      departmentName: sm.department?.name ?? null,
      juniorManagers: teamId ? (membersByTeam.get(teamId) ?? []) : [],
    };
  }

  // PM Managers sit at the same tier as Senior Managers, but specifically
  // under the VP of People Management — they don't lead a team_members
  // roster, so they're rendered as leaf branches with no Junior Managers.
  const pmBranches = (pmManagers ?? []).map((pm) => ({
    id: pm.id,
    full_name: pm.full_name,
    departmentName: peopleManagementDept ? "People Management" : null,
    juniorManagers: [] as { id: string; full_name: string }[],
    noJuniorManagersTier: true,
  }));

  const vpBranches = vicePresidents.map((vp) => {
    const isPeopleManagementVp = !!peopleManagementDept && vp.departmentIds.includes(peopleManagementDept.id);
    return {
      id: vp.id,
      full_name: vp.full_name,
      seniorManagers: [
        ...(isPeopleManagementVp ? pmBranches : []),
        ...(seniorManagers ?? [])
          .filter((sm) => currentReportsTo.get(sm.id)?.reports_to_id === vp.id)
          .map(smBranch),
      ],
    };
  });
  const unassignedSms = (seniorManagers ?? [])
    .filter((sm) => !currentReportsTo.get(sm.id)?.reports_to_id)
    .map(smBranch);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Hierarchy</h1>
        <p className="text-muted-foreground">
          Assign each Senior Manager / Team Leader to their reporting Vice President.
        </p>
      </div>

      <Card>
        <CardContent>
          <h2 className="mb-4 text-sm font-medium">Org Chart</h2>
          <OrgChart vps={vpBranches} unassigned={unassignedSms} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {!seniorManagers || seniorManagers.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              No Senior Managers yet. Create one from the Users page first.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Senior Manager</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Reports to</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {seniorManagers.map((sm) => {
                  const current = currentReportsTo.get(sm.id);
                  return (
                    <TableRow key={sm.id}>
                      <TableCell className="font-medium">{sm.full_name}</TableCell>
                      <TableCell>{sm.department?.name ?? "—"}</TableCell>
                      <TableCell>
                        {current?.reports_to ? (
                          <Badge variant="default">{current.reports_to.full_name}</Badge>
                        ) : (
                          <Badge variant="outline">Unassigned</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <AssignHierarchyDialog
                          seniorManager={sm}
                          vicePresidents={vicePresidents}
                          currentReportsToId={current?.reports_to_id ?? null}
                        />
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
