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

export default async function HierarchyPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const canManage =
    user.role === "administrator" || user.role === "lcp" || user.role === "pm_manager";

  if (!canManage) redirect("/dashboard");

  const supabase = await createClient();

  const [{ data: seniorManagers }, { data: hierarchyRows }] = await Promise.all([
    supabase
      .from("users")
      .select("*, department:departments!users_department_id_fkey(name)")
      .eq("role", "senior_manager")
      .eq("is_active", true)
      .order("full_name"),
    supabase.from("hierarchy").select("*, reports_to:users!hierarchy_reports_to_id_fkey(full_name)").is("effective_to", null),
  ]);

  const { data: vicePresidents } = await supabase
    .from("users")
    .select("*")
    .eq("role", "vice_president")
    .eq("is_active", true);

  const currentReportsTo = new Map(
    (hierarchyRows ?? []).map((h) => [h.user_id, h]),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Hierarchy</h1>
        <p className="text-muted-foreground">
          Assign each Senior Manager / Team Leader to their reporting Vice President.
        </p>
      </div>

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
                          vicePresidents={vicePresidents ?? []}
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
