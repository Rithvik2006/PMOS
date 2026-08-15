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
  CreateLecPhaseDialog,
  EditLecPhaseDialog,
  ToggleLecPhaseActiveButton,
} from "./lec-phase-dialogs";

export default async function LecPhasesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const canManage = user.role === "administrator" || user.role === "pm_manager";
  const supabase = await createClient();

  const [{ data: phases }, { data: departments }] = await Promise.all([
    supabase
      .from("lec_phases")
      .select("*, department:departments!lec_phases_department_id_fkey(name)")
      .order("department_id")
      .order("phase_order"),
    supabase.from("departments").select("*").eq("is_active", true).order("name"),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">LEC Phases</h1>
          <p className="text-muted-foreground">Knowledge base of LEC phases per department</p>
        </div>
        {canManage && <CreateLecPhaseDialog departments={departments ?? []} />}
      </div>

      <Card>
        <CardContent className="p-0">
          {!phases || phases.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No LEC phases configured yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Department</TableHead>
                  <TableHead>Phase</TableHead>
                  <TableHead>Order</TableHead>
                  <TableHead>Status</TableHead>
                  {canManage && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {phases.map((phase) => (
                  <TableRow key={phase.id} className={!phase.is_active ? "opacity-50" : undefined}>
                    <TableCell>{phase.department?.name}</TableCell>
                    <TableCell className="font-medium">{phase.phase_name}</TableCell>
                    <TableCell>{phase.phase_order}</TableCell>
                    <TableCell>
                      <Badge variant={phase.is_active ? "default" : "outline"}>
                        {phase.is_active ? "Active" : "Archived"}
                      </Badge>
                    </TableCell>
                    {canManage && (
                      <TableCell className="flex justify-end gap-1">
                        <EditLecPhaseDialog phase={phase} departments={departments ?? []} />
                        <ToggleLecPhaseActiveButton phase={phase} />
                      </TableCell>
                    )}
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
