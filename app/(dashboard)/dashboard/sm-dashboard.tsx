import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { MetricBar } from "@/components/shared/metric-bar";
import { computeTeamMetrics } from "@/lib/team-metrics";
import { currentPeriod, formatPeriod } from "@/lib/period";
import {
  getLeadershipStageDistribution,
  getUpcomingEvents,
  getSmActionItems,
  getRecentActivity,
} from "@/lib/dashboard-data";
import { BarListCard } from "@/components/dashboard/bar-list-card";
import { UpcomingEventsCard } from "@/components/dashboard/upcoming-events-card";
import { ActionItemsCard } from "@/components/dashboard/action-items-card";
import { RecentActivityCard } from "@/components/dashboard/recent-activity-card";
import type { CurrentUser } from "@/lib/auth/session";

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

export async function SmDashboard({ user, view }: { user: CurrentUser; view: "month" | "all" }) {
  const supabase = await createClient();

  const { data: team } = await supabase
    .from("teams")
    .select("id, name")
    .eq("team_leader_id", user.id)
    .single();

  if (!team) {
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

  const { data: members } = await supabase
    .from("team_members")
    .select("*")
    .eq("team_id", team.id)
    .eq("is_active", true)
    .order("full_name");

  const period = currentPeriod();
  const [metrics, leadershipStages, upcomingEvents, actionItems, recentActivity] = await Promise.all([
    computeTeamMetrics(supabase, team.id, members ?? [], view === "month" ? period : undefined),
    getLeadershipStageDistribution(supabase, team.id, period),
    getUpcomingEvents(supabase),
    getSmActionItems(supabase, user.id, team.id),
    getRecentActivity(supabase, { teamLeaderId: user.id, limit: 5 }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome, {user.full_name}</h1>
          <p className="text-muted-foreground">
            {members?.length ?? 0} Junior Manager{(members?.length ?? 0) === 1 ? "" : "s"}
          </p>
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <RateCard title="Team PDP Complete" value={metrics.teamPdpPct} />
        <RateCard title="Team Target vs Achieved" value={metrics.teamPerformancePct} />
        <RateCard title="Team Efficiency" value={metrics.teamEfficiencyPct} />
        <RateCard title="Team Engagement" value={metrics.teamEngagementPct} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <UpcomingEventsCard events={upcomingEvents} />
        <ActionItemsCard items={actionItems} />
        <RecentActivityCard items={recentActivity} />
      </div>

      <BarListCard
        title="Leadership Stage"
        bars={leadershipStages}
        emptyLabel="Add Junior Managers to your team to track leadership stages."
      />

      {(!members || members.length === 0) ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            Add Junior Managers to your team to see per-member metrics.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>PDP Completion</CardTitle>
              <CardDescription>Per member, all active PDPs</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {metrics.byMember.map(({ member, pdpPct }) => (
                <MetricBar key={member.id} label={member.full_name} value={pdpPct} />
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Target vs Achieved</CardTitle>
              <CardDescription>Per member{view === "month" ? `, ${formatPeriod(period)}` : ", all time"}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {metrics.byMember.map(({ member, performancePct }) => (
                <MetricBar key={member.id} label={member.full_name} value={performancePct} />
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Efficiency</CardTitle>
              <CardDescription>Weekly tasks completed vs assigned</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {metrics.byMember.map(({ member, efficiencyPct }) => (
                <MetricBar key={member.id} label={member.full_name} value={efficiencyPct} />
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Engagement</CardTitle>
              <CardDescription>Meetings present vs total</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {metrics.byMember.map(({ member, engagementPct }) => (
                <MetricBar key={member.id} label={member.full_name} value={engagementPct} />
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
