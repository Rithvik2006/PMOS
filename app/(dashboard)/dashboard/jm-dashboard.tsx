import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { computeTeamMetrics } from "@/lib/team-metrics";
import { currentPeriod, formatPeriod } from "@/lib/period";
import { weeksInMonth, formatWeekLabel } from "@/lib/week";
import { MEETING_ATTENDANCE_LABELS, MEETING_ATTENDANCE_BADGE_VARIANT } from "@/lib/validation/engagement";
import type { CurrentUser } from "@/lib/auth/session";
import type { Tables } from "@/lib/types/database.types";

const MEMBERSHIP_STATUS_LABELS: Record<Tables<"team_members">["membership_status"], string> = {
  active: "Active",
  inactive: "Inactive",
  alumni: "Alumni",
  on_leave: "On Leave",
};

function RateCard({ title, value }: { title: string; value: number | null }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-muted-foreground text-sm font-medium">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-3xl font-semibold tracking-tight">{value !== null ? `${value}%` : "—"}</p>
      </CardContent>
    </Card>
  );
}

export async function JmDashboard({ user, view }: { user: CurrentUser; view: "month" | "all" }) {
  const supabase = await createClient();

  const { data: member } = user.team_member_id
    ? await supabase.from("team_members").select("*, team:teams(id)").eq("id", user.team_member_id).single()
    : { data: null };

  if (!member || !member.team) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome, {user.full_name}</h1>
        </div>
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">No team found.</CardContent>
        </Card>
      </div>
    );
  }

  const teamId = member.team.id;
  const period = currentPeriod();
  const weeks = weeksInMonth(period);

  const [
    metrics,
    { data: parameters },
    { data: records },
    { data: tasks },
    { data: weekComments },
    { data: attendanceRaw },
  ] = await Promise.all([
    computeTeamMetrics(supabase, teamId, [member], view === "month" ? period : undefined),
    supabase
      .from("performance_parameters")
      .select("*")
      .eq("is_active", true)
      .or(`team_id.eq.${teamId},and(team_id.is.null,department_id.eq.${user.department_id})`)
      .order("parameter_name"),
    supabase
      .from("performance_records")
      .select("*")
      .eq("team_member_id", member.id)
      .in("week_start_date", weeks),
    supabase
      .from("weekly_tasks")
      .select("*")
      .eq("team_member_id", member.id)
      .in("week_start_date", weeks)
      .order("task_order"),
    // RLS only returns the comments the Senior Manager chose to share.
    supabase
      .from("performance_week_comments")
      .select("week_start_date, comment")
      .eq("team_member_id", member.id)
      .in("week_start_date", weeks),
    // Own attendance history, not the team's — this follows the member if
    // they're later moved to a different team (e.g. their old SM resigned),
    // instead of only showing meetings logged under their current team_id.
    supabase
      .from("engagement_attendance")
      .select("*, engagement_meetings(*)")
      .eq("team_member_id", member.id),
  ]);
  const own = metrics.byMember[0];

  const attendance = (attendanceRaw ?? []) as unknown as (Tables<"engagement_attendance"> & {
    engagement_meetings: Tables<"engagement_meetings"> | null;
  })[];
  const attendanceByMeeting = new Map(attendance.map((a) => [a.engagement_meeting_id, a]));
  const attendedMeetings = attendance
    .map((a) => a.engagement_meetings)
    .filter((m): m is Tables<"engagement_meetings"> => m !== null)
    .sort((a, b) => b.meeting_date.localeCompare(a.meeting_date));

  const { data: pdps } = await supabase
    .from("team_pdps")
    .select("*")
    .eq("team_member_id", member.id)
    .eq("is_active", true)
    .order("created_at");

  const pdpIds = (pdps ?? []).map((p) => p.id);
  const { data: quarters } =
    pdpIds.length > 0
      ? await supabase.from("team_pdp_quarters").select("*").in("team_pdp_id", pdpIds).order("quarter")
      : { data: [] as Tables<"team_pdp_quarters">[] };

  const quarterIds = (quarters ?? []).map((q) => q.id);
  const { data: actionSteps } =
    quarterIds.length > 0
      ? await supabase
          .from("team_pdp_action_steps")
          .select("*")
          .in("team_pdp_quarter_id", quarterIds)
          .order("step_order")
      : { data: [] as Tables<"team_pdp_action_steps">[] };

  const quartersByPdp = new Map<string, Tables<"team_pdp_quarters">[]>();
  for (const q of quarters ?? []) {
    const list = quartersByPdp.get(q.team_pdp_id) ?? [];
    list.push(q);
    quartersByPdp.set(q.team_pdp_id, list);
  }
  const stepsByQuarter = new Map<string, Tables<"team_pdp_action_steps">[]>();
  for (const s of actionSteps ?? []) {
    const list = stepsByQuarter.get(s.team_pdp_quarter_id) ?? [];
    list.push(s);
    stepsByQuarter.set(s.team_pdp_quarter_id, list);
  }

  const recordKey = (parameterId: string, week: string) => `${parameterId}|${week}`;
  const recordByKey = new Map((records ?? []).map((r) => [recordKey(r.parameter_id, r.week_start_date), r]));
  const commentByWeek = new Map((weekComments ?? []).map((c) => [c.week_start_date, c.comment]));
  const tasksByWeek = new Map<string, Tables<"weekly_tasks">[]>();
  for (const t of tasks ?? []) {
    const list = tasksByWeek.get(t.week_start_date) ?? [];
    list.push(t);
    tasksByWeek.set(t.week_start_date, list);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome, {user.full_name}</h1>
          <p className="text-muted-foreground">Your PDP, performance, and engagement at a glance</p>
        </div>
        <div className="flex gap-1 rounded-lg border p-1 text-sm">
          <Link
            href="/dashboard?view=month"
            className={`rounded-md px-3 py-1 ${view === "month" ? "bg-muted font-medium" : "text-muted-foreground"}`}
          >
            {formatPeriod(period)}
          </Link>
          <Link
            href="/dashboard?view=all"
            className={`rounded-md px-3 py-1 ${view === "all" ? "bg-muted font-medium" : "text-muted-foreground"}`}
          >
            All time
          </Link>
        </div>
      </div>

      <Card>
        <CardContent className="flex items-center gap-4 py-4">
          <Avatar size="lg">
            <AvatarImage src={user.avatar_url ?? undefined} alt={member.full_name} />
            <AvatarFallback>{member.full_name.slice(0, 2).toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="font-medium">{member.full_name}</p>
            <p className="text-muted-foreground text-sm">
              {member.email ?? "No email on file"}
              {member.phone && ` · ${member.phone}`}
            </p>
          </div>
          <Badge variant="secondary">{MEMBERSHIP_STATUS_LABELS[member.membership_status]}</Badge>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <RateCard title="PDP Complete" value={own?.pdpPct ?? null} />
        <RateCard title="Target vs Achieved" value={own?.performancePct ?? null} />
        <RateCard title="Efficiency" value={own?.efficiencyPct ?? null} />
        <RateCard title="Engagement" value={own?.engagementPct ?? null} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>My PDP</CardTitle>
        </CardHeader>
        <CardContent>
          {!pdps || pdps.length === 0 ? (
            <p className="text-muted-foreground text-sm">No PDPs added yet.</p>
          ) : (
            <div className="space-y-6">
              {pdps.map((pdp) => {
                const pdpQuarters = quartersByPdp.get(pdp.id) ?? [];
                const completedQuarterCount = pdpQuarters.filter((q) => {
                  const steps = stepsByQuarter.get(q.id) ?? [];
                  return steps.length > 0 && steps.every((s) => s.is_completed);
                }).length;

                return (
                  <div key={pdp.id} className="space-y-3 rounded-lg border p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{pdp.pdp_name}</span>
                      <Badge variant="secondary">{completedQuarterCount}/2 quarters complete</Badge>
                    </div>
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      {pdpQuarters.map((quarter) => {
                        const steps = stepsByQuarter.get(quarter.id) ?? [];
                        const allDone = steps.length > 0 && steps.every((s) => s.is_completed);
                        return (
                          <div key={quarter.id} className="space-y-2 rounded-lg border p-3 text-sm">
                            <div className="flex items-center justify-between">
                              <span className="font-medium">Q{quarter.quarter}</span>
                              <Badge variant={allDone ? "default" : "outline"}>
                                {allDone ? "Done" : `${steps.filter((s) => s.is_completed).length}/${steps.length || 0}`}
                              </Badge>
                            </div>
                            <div className="space-y-2">
                              {steps.length === 0 ? (
                                <p className="text-muted-foreground text-xs">No action steps yet.</p>
                              ) : (
                                steps.map((step) => (
                                  <div key={step.id} className="rounded-md border p-2">
                                    <div className="flex items-start gap-2">
                                      <span className={step.is_completed ? "text-success" : "text-muted-foreground"}>
                                        {step.is_completed ? "✓" : "○"}
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        <p className={step.is_completed ? "line-through opacity-70" : undefined}>
                                          {step.step_text}
                                        </p>
                                        {step.kpi && (
                                          <p className="text-muted-foreground text-xs">
                                            <span className="font-medium">KPI:</span> {step.kpi}
                                          </p>
                                        )}
                                        {step.measure_of_success && (
                                          <p className="text-muted-foreground text-xs">
                                            <span className="font-medium">MoS:</span> {step.measure_of_success}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                            {quarter.progress_notes && (
                              <p className="text-muted-foreground border-t pt-2 text-xs whitespace-pre-wrap">
                                {quarter.progress_notes}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Performance & Weekly Tasks</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {!parameters || parameters.length === 0 ? (
            <p className="text-muted-foreground text-sm">No performance parameters set for your team yet.</p>
          ) : (
            weeks.map((week) => {
              const weekTasks = tasksByWeek.get(week) ?? [];
              return (
                <div key={week} className="space-y-3 rounded-lg border p-4">
                  <h3 className="font-medium">{formatWeekLabel(week)}</h3>

                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Parameter</TableHead>
                        <TableHead>Target</TableHead>
                        <TableHead>Achieved</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {parameters.map((p) => {
                        const record = recordByKey.get(recordKey(p.id, week));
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
                            <TableCell>{record?.target ?? "—"}</TableCell>
                            <TableCell>{record?.achieved ?? "—"}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>

                  <div className="space-y-1.5">
                    <p className="text-sm font-medium">Weekly Tasks</p>
                    {weekTasks.length === 0 ? (
                      <p className="text-muted-foreground text-xs">No tasks assigned.</p>
                    ) : (
                      <ul className="space-y-1">
                        {weekTasks.map((t) => (
                          <li key={t.id} className="flex items-center gap-2 text-sm">
                            <span className={t.is_completed ? "text-success" : "text-muted-foreground"}>
                              {t.is_completed ? "✓" : "○"}
                            </span>
                            <span className={t.is_completed ? "flex-1 line-through opacity-70" : "flex-1"}>
                              {t.task_text}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {commentByWeek.get(week) && (
                    <div className="space-y-1.5">
                      <p className="text-sm font-medium">Comment from your Senior Manager</p>
                      <p className="text-sm whitespace-pre-wrap">{commentByWeek.get(week)}</p>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Engagement</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {attendedMeetings.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No engagement meetings recorded for you yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Meeting</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attendedMeetings.map((m) => {
                  const a = attendanceByMeeting.get(m.id)!;
                  return (
                    <TableRow key={m.id}>
                      <TableCell className="font-medium">{m.engagement_type || "Engagement"}</TableCell>
                      <TableCell>{m.meeting_date}</TableCell>
                      <TableCell>
                        <Badge variant={MEETING_ATTENDANCE_BADGE_VARIANT[a.status]}>
                          {MEETING_ATTENDANCE_LABELS[a.status]}
                        </Badge>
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
