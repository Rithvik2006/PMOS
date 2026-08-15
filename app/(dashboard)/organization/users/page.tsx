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
import { EditUserDialog } from "./edit-user-dialog";
import { ToggleUserActiveButton } from "./toggle-user-active-button";
import { SetPasswordDialog } from "./set-password-dialog";
import { DeleteUserButton } from "./delete-user-button";
import { ROLE_LABEL } from "@/lib/nav-config";

export default async function UsersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const canManage =
    user.role === "administrator" || user.role === "lcp" || user.role === "pm_manager";

  if (!canManage) redirect("/dashboard");

  const supabase = await createClient();

  const [{ data: users }, { data: departments }] = await Promise.all([
    supabase
      .from("users")
      .select("*, department:departments!users_department_id_fkey(name)")
      .order("full_name"),
    supabase.from("departments").select("*").eq("is_active", true).order("name"),
  ]);

  const vicePresidents = (users ?? []).filter((u) => u.role === "vice_president");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
          <p className="text-muted-foreground">
            {users?.length ?? 0} user{users?.length === 1 ? "" : "s"}
          </p>
        </div>
        <CreateUserDialog departments={departments ?? []} vicePresidents={vicePresidents} />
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
                    <TableCell>{u.department?.name ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant={u.is_active ? "default" : "outline"}>
                        {u.is_active ? "Active" : "Disabled"}
                      </Badge>
                    </TableCell>
                    <TableCell className="flex justify-end gap-1">
                      <EditUserDialog targetUser={u} departments={departments ?? []} />
                      <SetPasswordDialog userId={u.id} userName={u.full_name} />
                      <ToggleUserActiveButton id={u.id} isActive={u.is_active} />
                      <DeleteUserButton id={u.id} fullName={u.full_name} />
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
