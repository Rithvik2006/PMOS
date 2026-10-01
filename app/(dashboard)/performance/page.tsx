import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AddCustomParameterDialog, RemoveCustomParameterDialog } from "./performance-dialogs";
import { MemberWeekCard } from "./member-week-card";
import { WeekNav } from "@/components/shared/week-nav";
import { currentPeriod, formatPeriod, shiftPeriod } from "@/lib/period";
import { weeksInMonth, currentWeekStart } from "@/lib/week";
import type { Tables } from "@/lib/types/database.types";

// Prev/Today/Next controls so past months stay reachable instead of the
// page always showing the current month — matches the pattern used on
// /team-tracker/[teamId].
function PeriodNav({ period }: { period: string }) {
  const isCurrentPeriod = period === currentPeriod();
  return (
    <div className="flex items-center gap-1">
      <Link
        href={`/performance?period=${shiftPeriod(period, -1)}`}
        className="hover:bg-accent inline-flex size-7 items-center justify-center rounded-md"
        aria-label="Previous month"
      >
        <ChevronLeft className="size-4" />
      </Link>
      {!isCurrentPeriod && (
        <Link href="/performance" className="text-primary text-xs hover:underline">
          Today
        </Link>
      )}
      <Link
        href={`/performance?period=${shiftPeriod(period, 1)}`}
        className="hover:bg-accent inline-flex size-7 items-center justify-center rounded-md"
        aria-label="Next month"
      >
        <ChevronRight className="size-4" />
      </Link>
    </div>
  );
}

export default async function PerformancePage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; week?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "senior_manager") redirect("/team-tracker");

  const { period: periodParam, week: weekParam } = await searchParams;
  const period = /^\d{4}-\d{2}-01$/.test(periodParam ?? "") ? periodParam! : currentPeriod();
  const weeks = weeksInMonth(period);
  // Default to the current week when viewing this month, otherwise week 1.
  const selectedWeek =
    weekParam && weeks.includes(weekParam)
      ? weekParam
      : weeks.includes(currentWeekStart())
        ? currentWeekStart()
        : weeks[0];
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

  const { data: comments } =
    memberIds.length > 0
      ? await supabase
          .from("performance_week_comments")
          .select("team_member_id, comment, visible_to_member")
          .in("team_member_id", memberIds)
          .eq("week_start_date", selectedWeek)
      : { data: [] as { team_member_id: string; comment: string; visible_to_member: boolean }[] };
  const commentByMember = new Map((comments ?? []).map((c) => [c.team_member_id, c]));

  const [{ data: records }, { data: tasks }] =
    memberIds.length > 0
      ? await Promise.all([
          supabase
            .from("performance_records")
            .select("*")
            .in("team_member_id", memberIds)
            .eq("week_start_date", selectedWeek),
          supabase
            .from("weekly_tasks")
            .select("*")
            .in("team_member_id", memberIds)
            .eq("week_start_date", selectedWeek)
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
        <div className="flex items-center gap-2">
          <PeriodNav period={period} />
          <AddCustomParameterDialog />
        </div>
      </div>

      {(parameters ?? []).some((p) => p.team_id) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Your custom parameters</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {(parameters ?? [])
              .filter((p) => p.team_id)
              .map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm">
                  <span className="font-medium">{p.parameter_name}</span>
                  <RemoveCustomParameterDialog
                    parameterId={p.id}
                    parameterName={p.parameter_name}
                    periodLabel={formatPeriod(period)}
                    weekStartDates={weeks}
                  />
                </div>
              ))}
          </CardContent>
        </Card>
      )}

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
        <>
          <WeekNav basePath="/performance" period={period} weeks={weeks} selected={selectedWeek} />

          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Jump to:</span>
            {members.map((m) => (
              <a key={m.id} href={`#jm-${m.id}`} className="hover:bg-accent rounded-md border px-2 py-1">
                {m.full_name}
              </a>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {members.map((member) => (
              <MemberWeekCard
                key={member.id}
                anchorId={`jm-${member.id}`}
                member={member}
                week={selectedWeek}
                tasks={tasksByMemberWeek.get(`${member.id}|${selectedWeek}`) ?? []}
                comment={commentByMember.get(member.id)?.comment ?? null}
                commentVisibleToMember={commentByMember.get(member.id)?.visible_to_member ?? false}
                parameters={parameters}
                recordsByParameter={
                  new Map(
                    parameters.flatMap((p) => {
                      const r = recordByKey.get(recordKey(member.id, p.id, selectedWeek));
                      return r ? [[p.id, r] as const] : [];
                    }),
                  )
                }
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
