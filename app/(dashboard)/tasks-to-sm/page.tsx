import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { parsePeriod, formatPeriod } from "@/lib/period";
import { PeriodNav } from "@/components/shared/period-nav";
import { weeksInMonth, formatWeekLabel } from "@/lib/week";
import { AddSmTaskDialog, RemoveSmTaskButton } from "./sm-task-dialogs";
import { AddSmTvaDialog, RemoveSmTvaButton } from "./sm-tva-dialogs";
import type { Tables } from "@/lib/types/database.types";

export default async function TasksToSmPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "senior_manager") redirect("/my-tasks");

  const period = parsePeriod((await searchParams).period);
  const weeks = weeksInMonth(period);
  const supabase = await createClient();

  // Any VP can assign tasks / Target vs Achieved to any Senior Manager,
  // not just ones in their own department — same org-wide list as
  // admin/lcp/pm_manager get. PM Managers are included too — they sit at
  // the same tier as Senior Managers under People Management.
  const { data: sms } = await supabase
    .from("users")
    .select("id, full_name, department:departments!users_department_id_fkey(name)")
    .in("role", ["senior_manager", "pm_manager"])
    .eq("is_active", true)
    .order("full_name");

  const smIds = (sms ?? []).map((s) => s.id);
  const [{ data: tasks }, { data: tva }] = await Promise.all([
    smIds.length > 0
      ? supabase
          .from("sm_tasks")
          .select("*")
          .in("senior_manager_id", smIds)
          .or(`and(period_type.eq.monthly,period_date.eq.${period}),and(period_type.eq.weekly,period_date.in.(${weeks.join(",")}))`)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as Tables<"sm_tasks">[] }),
    smIds.length > 0
      ? supabase
          .from("sm_tva_records")
          .select("*")
          .in("senior_manager_id", smIds)
          .or(`and(period_type.eq.monthly,period_date.eq.${period}),and(period_type.eq.weekly,period_date.in.(${weeks.join(",")}))`)
          .order("parameter_name")
      : Promise.resolve({ data: [] as Tables<"sm_tva_records">[] }),
  ]);

  const tasksBySm = new Map<string, Tables<"sm_tasks">[]>();
  for (const t of tasks ?? []) {
    const list = tasksBySm.get(t.senior_manager_id) ?? [];
    list.push(t);
    tasksBySm.set(t.senior_manager_id, list);
  }
  const tvaBySm = new Map<string, Tables<"sm_tva_records">[]>();
  for (const r of tva ?? []) {
    const list = tvaBySm.get(r.senior_manager_id) ?? [];
    list.push(r);
    tvaBySm.set(r.senior_manager_id, list);
  }

  function periodLabel(row: { period_type: string; period_date: string }) {
    return row.period_type === "weekly" ? formatWeekLabel(row.period_date) : formatPeriod(row.period_date);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tasks to SM</h1>
          <p className="text-muted-foreground">
            Assign tasks and Target vs Achieved to Senior Managers — {formatPeriod(period)}
          </p>
        </div>
        <PeriodNav basePath="/tasks-to-sm" period={period} />
      </div>

      {!sms || sms.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">No Senior Managers found.</CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {sms.map((sm) => {
            const smTasks = tasksBySm.get(sm.id) ?? [];
            const smTva = tvaBySm.get(sm.id) ?? [];
            return (
              <Card key={sm.id}>
                <CardHeader>
                  <CardTitle>
                    {sm.full_name} <span className="text-muted-foreground font-normal">— {sm.department?.name}</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium">Tasks</p>
                      <AddSmTaskDialog key={period} seniorManagerId={sm.id} period={period} />
                    </div>
                    {smTasks.length === 0 ? (
                      <p className="text-muted-foreground text-xs">No tasks assigned this month.</p>
                    ) : (
                      <ul className="space-y-1">
                        {smTasks.map((t) => (
                          <li key={t.id} className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm">
                            <span className={t.is_completed ? "line-through opacity-70" : undefined}>
                              {t.task_text}
                              <span className="text-muted-foreground ml-2 text-xs">({periodLabel(t)})</span>
                            </span>
                            <RemoveSmTaskButton id={t.id} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium">Target vs Achieved</p>
                      <AddSmTvaDialog key={period} seniorManagerId={sm.id} period={period} />
                    </div>
                    {smTva.length === 0 ? (
                      <p className="text-muted-foreground text-xs">No targets set this month.</p>
                    ) : (
                      <ul className="space-y-1">
                        {smTva.map((r) => (
                          <li key={r.id} className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm">
                            <span>
                              {r.parameter_name} ({periodLabel(r)}): {r.target ?? "—"} / {r.achieved ?? "—"}
                            </span>
                            <div className="flex items-center gap-2">
                              <AddSmTvaDialog
                                key={period}
                                seniorManagerId={sm.id}
                                period={period}
                                existing={{
                                  parameter_name: r.parameter_name,
                                  period_type: r.period_type as "monthly" | "weekly",
                                  period_date: r.period_date,
                                  target: r.target,
                                  achieved: r.achieved,
                                }}
                              />
                              <RemoveSmTvaButton id={r.id} />
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
