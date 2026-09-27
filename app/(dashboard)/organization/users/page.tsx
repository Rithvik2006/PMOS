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
import { CreateUserDialog } from "./create-user-dialog";
import { BulkImportUsersDialog } from "./bulk-import-users-dialog";
import { EditUserDialog } from "./edit-user-dialog";
import { SetPasswordDialog } from "./set-password-dialog";
import { DeleteUserButton } from "./delete-user-button";
import { TerminateUserButton, ResignUserButton, RestoreUserButton } from "./terminate-user-button";
import { MoveUserDialog } from "./move-user-dialog";
import { ROLE_LABEL } from "@/lib/nav-config";
import { isOrgManager } from "@/lib/auth/guards";
import { RemovedMembersTable } from "./removed-members-table";
import { JmsWithoutLoginTable } from "./jms-without-login-table";
import { ExcludeFromGrowthButton } from "./exclude-from-growth-button";

export default async function UsersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const canManage = isOrgManager(user);

  if (!canManage) redirect("/dashboard");

  const supabase = await createClient();

  const [{ data: users }, { data: departments }, { data: teams }] = await Promise.all([
    supabase
      .from("users")
      .select("*, department:departments!users_department_id_fkey(name)")
      .order("full_name"),
    supabase.from("departments").select("*").eq("is_active", true).order("name"),
    supabase
      .from("teams")
      .select(
        "id, team_leader:users!teams_team_leader_id_fkey(full_name), department:departments!teams_department_id_fkey(name)",
      )
      .eq("is_active", true)
      .order("created_at"),
  ]);

  const teamOptions = (teams ?? []).map((t) => ({
    id: t.id,
    label: `${t.team_leader?.full_name ?? "Unknown"}'s team — ${t.department?.name ?? "No department"}`,
  }));

  const vpIds = (users ?? []).filter((u) => u.role === "vice_president").map((u) => u.id);
  const { data: extraDeptRows } =
    vpIds.length > 0
      ? await supabase
          .from("user_departments")
          .select("user_id, department_id, department:departments(name)")
          .in("user_id", vpIds)
      : { data: [] as { user_id: string; department_id: string; department: { name: string } | null }[] };

  const extraDeptIdsByUser = new Map<string, string[]>();
  const extraDeptNamesByUser = new Map<string, string[]>();
  for (const row of extraDeptRows ?? []) {
    extraDeptIdsByUser.set(row.user_id, [...(extraDeptIdsByUser.get(row.user_id) ?? []), row.department_id]);
    if (row.department) {
      extraDeptNamesByUser.set(row.user_id, [...(extraDeptNamesByUser.get(row.user_id) ?? []), row.department.name]);
    }
  }

  const vicePresidents = (users ?? [])
    .filter((u) => u.role === "vice_president")
    .map((u) => ({
      ...u,
      departmentIds: [...(u.department_id ? [u.department_id] : []), ...(extraDeptIdsByUser.get(u.id) ?? [])],
    }));

  // Junior Managers who exist as a team_members roster entry but have no
  // `users` login yet — surfaced here so an org manager can give one
  // without having to go find the right Senior Manager's team first.
  const [{ data: linkedTeamMemberRows }, { data: teamMembersWithoutLogin }] = await Promise.all([
    supabase.from("users").select("team_member_id").not("team_member_id", "is", null),
    supabase
      .from("team_members")
      .select(
        "id, full_name, email, exclude_from_growth, team:teams(team_leader:users!teams_team_leader_id_fkey(full_name), department:departments!teams_department_id_fkey(name))",
      )
      .eq("is_active", true)
      .order("full_name"),
  ]);
  const linkedTeamMemberIds = new Set((linkedTeamMemberRows ?? []).map((r) => r.team_member_id));
  const jmsWithoutLogin = (teamMembersWithoutLogin ?? [])
    .filter((tm) => !linkedTeamMemberIds.has(tm.id))
    .map((tm) => ({
      id: tm.id,
      full_name: tm.full_name,
      excluded: tm.exclude_from_growth,
      teamLeader: tm.team?.team_leader?.full_name ?? null,
      department: tm.team?.department?.name ?? null,
    }));

  // Roster Junior Managers taken off a team (by their Senior Manager, or by
  // resign/terminate) so an org manager can reactivate, flag or delete them.
  const { data: removedRows } = await supabase
    .from("team_members")
    .select(
      "id, full_name, left_at, exclude_from_growth, separation_type, team:teams(team_leader:users!teams_team_leader_id_fkey(full_name), department:departments!teams_department_id_fkey(name))",
    )
    .eq("is_active", false)
    .order("left_at", { ascending: false, nullsFirst: false });
  const removedIds = (removedRows ?? []).map((r) => r.id);
  const { data: removedLogins } =
    removedIds.length > 0
      ? await supabase.from("users").select("id, team_member_id, is_active").in("team_member_id", removedIds)
      : { data: [] as { id: string; team_member_id: string | null; is_active: boolean }[] };
  const loginByMember = new Map((removedLogins ?? []).map((l) => [l.team_member_id, l]));
  const removedMembers = (removedRows ?? []).map((r) => ({
    id: r.id,
    full_name: r.full_name,
    teamLeader: r.team?.team_leader?.full_name ?? null,
    department: r.team?.department?.name ?? null,
    leftAt: r.left_at,
    excluded: r.exclude_from_growth,
    separationType: r.separation_type,
    login: (loginByMember.has(r.id) ? (loginByMember.get(r.id)?.is_active ? "active" : "disabled") : "none") as
      | "none"
      | "active"
      | "disabled",
    loginUserId: loginByMember.get(r.id)?.id ?? null,
  }));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
          <p className="text-muted-foreground">
            {users?.length ?? 0} user{users?.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex gap-2">
          <BulkImportUsersDialog />
          <CreateUserDialog departments={departments ?? []} vicePresidents={vicePresidents} />
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          {!users || users.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              No users yet. Create the first one to get started.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">{u.full_name}</TableCell>
                    <TableCell className="text-muted-foreground">{u.email}</TableCell>
                    <TableCell>{ROLE_LABEL[u.role]}</TableCell>
                    <TableCell>
                      {u.department?.name ?? "—"}
                      {(extraDeptNamesByUser.get(u.id)?.length ?? 0) > 0 && (
                        <Badge variant="outline" className="ml-1.5" title={extraDeptNamesByUser.get(u.id)!.join(", ")}>
                          +{extraDeptNamesByUser.get(u.id)!.length} more
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={u.is_active ? "default" : "outline"}>
                        {u.is_active ? "Active" : "Disabled"}
                      </Badge>
                      {!u.is_active && u.separation_type && (
                        <Badge variant="destructive" className="ml-1.5">
                          {u.separation_type === "terminated" ? "Terminated" : "Resigned"}
                        </Badge>
                      )}
                      {u.exclude_from_growth && (
                        <Badge variant="outline" className="ml-1.5" title="Not counted in membership growth">
                          Not counted
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="flex justify-end gap-1">
                      <EditUserDialog
                        targetUser={u}
                        departments={departments ?? []}
                        extraDepartmentIds={extraDeptIdsByUser.get(u.id) ?? []}
                      />
                      <SetPasswordDialog userId={u.id} userName={u.full_name} />
                      <ExcludeFromGrowthButton id={u.id} fullName={u.full_name} excluded={u.exclude_from_growth} />
                      <MoveUserDialog targetUser={u} departments={departments ?? []} teams={teamOptions} />
                      {u.is_active ? (
                        <>
                          <ResignUserButton id={u.id} fullName={u.full_name} />
                          <TerminateUserButton id={u.id} fullName={u.full_name} />
                        </>
                      ) : (
                        <RestoreUserButton id={u.id} fullName={u.full_name} />
                      )}
                      <DeleteUserButton id={u.id} fullName={u.full_name} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="p-4 pb-0">
            <h2 className="text-lg font-medium">Junior Managers without a login</h2>
            <p className="text-muted-foreground text-sm">
              On their Senior Manager&apos;s roster but haven&apos;t been given a login yet
            </p>
          </div>
          <JmsWithoutLoginTable jms={jmsWithoutLogin} teams={teamOptions} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="p-4 pb-0">
            <h2 className="text-lg font-medium">Removed Junior Managers</h2>
            <p className="text-muted-foreground text-sm">
              Taken off a team roster (disabled by their Senior Manager, resigned or terminated)
            </p>
          </div>
          <RemovedMembersTable members={removedMembers} />
        </CardContent>
      </Card>
    </div>
  );
}
