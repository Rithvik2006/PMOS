import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  AddCustomParameterDialog,
  RecordPerformanceDialog,
  AddWeeklyTaskDialog,
  WeeklyTaskCheckbox,
  RemoveWeeklyTaskButton,
} from "./performance-dialogs";
import { currentPeriod, formatPeriod } from "@/lib/period";
import { weeksInMonth, formatWeekLabel } from "@/lib/week";
import type { Tables } from "@/lib/types/database.types";

export default async function PerformancePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "senior_manager") redirect("/team-tracker");

  const period = currentPeriod();
  const weeks = weeksInMonth(period);
  const supabase = await createClient();

  const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", user.id).single();
  if (!team) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight">Performance</h1>
        <p className="text-muted-foreground">No team found.</p>
      </div>
    );
  }

  const [{ data: members }, { data: parameters }] = await Promise.all([
    supabase.from("team_members").select("*").eq("team_id", team.id).eq("is_active", true).order("full_name"),
    supabase
      .from("performance_parameters")
      .select("*")
      .eq("is_active", true)
      .or(`team_id.eq.${team.id},and(team_id.is.null,department_id.eq.${user.department_id})`)
      .order("parameter_name"),
  ]);

  const memberIds = (members ?? []).map((m) => m.id);

  const [{ data: records }, { data: tasks }] =
    memberIds.length > 0
      ? await Promise.all([
          supabase
            .from("performance_records")
            .select("*")
            .in("team_member_id", memberIds)
            .in("week_start_date", weeks),
          supabase
            .from("weekly_tasks")
            .select("*")
            .in("team_member_id", memberIds)
            .in("week_start_date", weeks)
            .order("task_order"),
        ])
      : [{ data: [] as Tables<"performance_records">[] }, { data: [] as Tables<"weekly_tasks">[] }];

  const recordKey = (memberId: string, parameterId: string, week: string) => `${memberId}|${parameterId}|${week}`;
  const recordByKey = new Map((records ?? []).map((r) => [recordKey(r.team_member_id, r.parameter_id, r.week_start_date), r]));

  const tasksByMemberWeek = new Map<string, Tables<"weekly_tasks">[]>();
  for (const t of tasks ?? []) {
    const key = `${t.team_member_id}|${t.week_start_date}`;
    const list = tasksByMemberWeek.get(key) ?? [];
    list.push(t);
    tasksByMemberWeek.set(key, list);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Performance</h1>
          <p className="text-muted-foreground">{formatPeriod(period)}</p>
        </div>
        <AddCustomParameterDialog />
      </div>

      {!members || members.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            No Junior Managers on your team yet.
          </CardContent>
        </Card>
      ) : !parameters || parameters.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            No performance parameters yet. Add a custom one, or ask your PM Manager to configure department
            defaults.
          </CardContent>
        </Card>
      ) : (
        members.map((member) => (
          <Card key={member.id}>
            <CardHeader>
              <CardTitle>{member.full_name}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {weeks.map((week) => {
                const weekTasks = tasksByMemberWeek.get(`${member.id}|${week}`) ?? [];
                return (
                  <div key={week} className="space-y-3 rounded-lg border p-4">
                    <h3 className="font-medium">{formatWeekLabel(week)}</h3>

                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Parameter</TableHead>
                          <TableHead>Target / Achieved</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {parameters.map((p) => {
                          const record = recordByKey.get(recordKey(member.id, p.id, week));
                          return (
                            <TableRow key={p.id}>
                              <TableCell className="font-medium">
                                {p.parameter_name}
                                {p.team_id && (
                                  <Badge variant="outline" className="ml-2">
                                    Custom
                                  </Badge>
                                )}
                              </TableCell>
                              <TableCell>
                                <RecordPerformanceDialog
                                  parameterId={p.id}
                                  parameterName={p.parameter_name}
                                  teamMemberId={member.id}
                                  weekStartDate={week}
                                  weekLabel={formatWeekLabel(week)}
                                  current={record ? { target: record.target, achieved: record.achieved } : null}
                                />
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium">Weekly Tasks</p>
                        <AddWeeklyTaskDialog teamMemberId={member.id} weekStartDate={week} />
                      </div>
                      {weekTasks.length === 0 ? (
                        <p className="text-muted-foreground text-xs">No tasks assigned.</p>
                      ) : (
                        <ul className="space-y-1">
                          {weekTasks.map((t) => (
                            <li key={t.id} className="flex items-center gap-2 text-sm">
                              <WeeklyTaskCheckbox id={t.id} isCompleted={t.is_completed} />
                              <span className={t.is_completed ? "flex-1 line-through opacity-70" : "flex-1"}>
                                {t.task_text}
                              </span>
                              <RemoveWeeklyTaskButton id={t.id} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
