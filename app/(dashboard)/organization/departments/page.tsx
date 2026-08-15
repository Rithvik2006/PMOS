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
import {
  CreateDepartmentDialog,
  RenameDepartmentDialog,
  ToggleDepartmentActiveButton,
  DeleteDepartmentButton,
} from "./department-dialogs";

export default async function DepartmentsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const canManage =
    user.role === "administrator" || user.role === "lcp" || user.role === "pm_manager";

  if (!canManage) redirect("/dashboard");

  const supabase = await createClient();
  const { data: departments } = await supabase
    .from("departments")
    .select("*")
    .order("is_active", { ascending: false })
    .order("name");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Departments</h1>
          <p className="text-muted-foreground">
            {departments?.length ?? 0} department{departments?.length === 1 ? "" : "s"}
          </p>
        </div>
        <CreateDepartmentDialog />
      </div>

      <Card>
        <CardContent className="p-0">
          {!departments || departments.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              No departments yet. Create the first one to get started.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {departments.map((dept) => (
                  <TableRow key={dept.id}>
                    <TableCell className="font-medium">{dept.name}</TableCell>
                    <TableCell>
                      {dept.is_people_management ? (
                        <Badge variant="secondary">People Management</Badge>
                      ) : (
                        <span className="text-muted-foreground">Functional</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={dept.is_active ? "default" : "outline"}>
                        {dept.is_active ? "Active" : "Archived"}
                      </Badge>
                    </TableCell>
                    <TableCell className="flex justify-end gap-1">
                      <RenameDepartmentDialog department={dept} />
                      <ToggleDepartmentActiveButton department={dept} />
                      <DeleteDepartmentButton department={dept} />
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
