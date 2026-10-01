import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { parsePeriod, formatPeriod } from "@/lib/period";
import { PeriodNav } from "@/components/shared/period-nav";
import { weeksInMonth, formatWeekLabel } from "@/lib/week";
import { SmTaskCheckbox } from "./sm-task-checkbox";

export default async function MyTasksPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "senior_manager" && user.role !== "pm_manager") redirect("/tasks-to-sm");

  const period = parsePeriod((await searchParams).period);
  const weeks = weeksInMonth(period);
  const supabase = await createClient();

  const periodFilter = `and(period_type.eq.monthly,period_date.eq.${period}),and(period_type.eq.weekly,period_date.in.(${weeks.join(",")}))`;

  const [{ data: tasks }, { data: tva }] = await Promise.all([
    supabase
      .from("sm_tasks")
      .select("*")
      .eq("senior_manager_id", user.id)
      .or(periodFilter)
      .order("created_at", { ascending: false }),
    supabase.from("sm_tva_records").select("*").eq("senior_manager_id", user.id).or(periodFilter).order("parameter_name"),
  ]);

  function periodLabel(row: { period_type: string; period_date: string }) {
    return row.period_type === "weekly" ? formatWeekLabel(row.period_date) : formatPeriod(row.period_date);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My Tasks</h1>
          <p className="text-muted-foreground">
            Assigned by your VP, PM Manager, LCP, or Administrator — {formatPeriod(period)}
          </p>
        </div>
        <PeriodNav basePath="/my-tasks" period={period} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Tasks</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {!tasks || tasks.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tasks assigned this month.</p>
          ) : (
            tasks.map((t) => (
              <div key={t.id} className="flex items-center gap-2 rounded-md border p-3 text-sm">
                <SmTaskCheckbox id={t.id} isCompleted={t.is_completed} />
                <span className={t.is_completed ? "flex-1 line-through opacity-70" : "flex-1"}>
                  {t.task_text}
                  <span className="text-muted-foreground ml-2 text-xs">({periodLabel(t)})</span>
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Target vs Achieved</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {!tva || tva.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No targets set this month.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Parameter</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Achieved</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tva.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.parameter_name}</TableCell>
                    <TableCell className="text-muted-foreground">{periodLabel(r)}</TableCell>
                    <TableCell>{r.target ?? "—"}</TableCell>
                    <TableCell>{r.achieved ?? "—"}</TableCell>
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
