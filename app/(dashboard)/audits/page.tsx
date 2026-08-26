import Link from "next/link";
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
import { formatPeriod } from "@/lib/period";
import { formatIST } from "@/lib/date";
import { CreateAuditCycleDialog } from "./audit-cycle-dialogs";

const STATUS_VARIANT: Record<string, "success" | "outline" | "secondary"> = {
  draft: "outline",
  active: "success",
  closed: "secondary",
};

export default async function AuditsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const canManage =
    user.role === "administrator" || user.role === "pm_manager" || user.role === "vice_president";

  const supabase = await createClient();
  const cyclesQuery = supabase.from("audit_cycles").select("*").order("period", { ascending: false });
  // Senior Managers only see a cycle once leadership has activated it —
  // "draft" cycles are still being configured and shouldn't be visible.
  const { data: cycles } =
    user.role === "senior_manager" ? await cyclesQuery.neq("status", "draft") : await cyclesQuery;

  const showCounts = user.role !== "senior_manager";
  const counts = new Map<
    string,
    { totalTeams: number; submitted: number; pass: number; fail: number }
  >();
  if (showCounts && cycles) {
    const { count: totalTeams } = await supabase
      .from("teams")
      .select("id", { count: "exact", head: true });

    await Promise.all(
      cycles.map(async (cycle) => {
        const { data: submissions } = await supabase
          .from("audit_submissions")
          .select("id, audit_results(initial_result, final_result)")
          .eq("audit_cycle_id", cycle.id);

        let pass = 0;
        let fail = 0;
        for (const s of submissions ?? []) {
          const result = s.audit_results?.final_result ?? s.audit_results?.initial_result;
          if (result === "pass") pass += 1;
          else if (result === "fail") fail += 1;
        }

        counts.set(cycle.id, {
          totalTeams: totalTeams ?? 0,
          submitted: submissions?.length ?? 0,
          pass,
          fail,
        });
      }),
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Audits</h1>
          <p className="text-muted-foreground">Monthly audit cycles across the organization</p>
        </div>
        {canManage && <CreateAuditCycleDialog />}
      </div>

      <Card>
        <CardContent className="p-0">
          {!cycles || cycles.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No audit cycles created yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Submission Deadline</TableHead>
                  <TableHead>Status</TableHead>
                  {showCounts && (
                    <>
                      <TableHead>Submitted</TableHead>
                      <TableHead>Pass</TableHead>
                      <TableHead>Fail</TableHead>
                    </>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {cycles.map((cycle) => {
                  const c = counts.get(cycle.id);
                  return (
                    <TableRow key={cycle.id}>
                      <TableCell className="font-medium">
                        <Link href={`/audits/${cycle.id}`} className="hover:underline">
                          {cycle.name}
                        </Link>
                      </TableCell>
                      <TableCell>{formatPeriod(cycle.period)}</TableCell>
                      <TableCell>{formatIST(cycle.submission_deadline)}</TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANT[cycle.status]}>{cycle.status}</Badge>
                      </TableCell>
                      {showCounts && c && (
                        <>
                          <TableCell>
                            {c.submitted}/{c.totalTeams}
                          </TableCell>
                          <TableCell className="text-success font-medium">{c.pass}</TableCell>
                          <TableCell className="text-destructive font-medium">{c.fail}</TableCell>
                        </>
                      )}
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
