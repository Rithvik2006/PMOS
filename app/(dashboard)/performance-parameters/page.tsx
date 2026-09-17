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
  CreateParameterDialog,
  BulkCreateParametersDialog,
  ToggleParameterActiveButton,
  DeleteParameterButton,
} from "./parameter-dialogs";

export default async function PerformanceParametersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const canManage =
    user.role === "administrator" ||
    user.role === "pm_manager" ||
    user.role === "lcp" ||
    user.role === "vice_president";
  if (!canManage) redirect("/dashboard");

  const supabase = await createClient();
  const [{ data: parameters }, { data: departments }] = await Promise.all([
    supabase
      .from("performance_parameters")
      .select("*, department:departments!performance_parameters_department_id_fkey(name)")
      .is("team_id", null)
      .order("department_id")
      .order("parameter_name"),
    supabase.from("departments").select("*").eq("is_active", true).order("name"),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Performance Parameters</h1>
          <p className="text-muted-foreground">
            Department-wide defaults. Senior Managers can also add their own custom parameters.
          </p>
        </div>
        <div className="flex gap-2">
          <BulkCreateParametersDialog departments={departments ?? []} />
          <CreateParameterDialog departments={departments ?? []} />
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          {!parameters || parameters.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No default parameters configured yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Department</TableHead>
                  <TableHead>Parameter</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {parameters.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{p.department?.name}</TableCell>
                    <TableCell className="font-medium">{p.parameter_name}</TableCell>
                    <TableCell>
                      <Badge variant={p.is_active ? "default" : "outline"}>
                        {p.is_active ? "Active" : "Archived"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <ToggleParameterActiveButton parameter={p} />
                        <DeleteParameterButton parameter={p} />
                      </div>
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
