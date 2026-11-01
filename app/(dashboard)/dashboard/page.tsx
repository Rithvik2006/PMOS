import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { ROLE_LABEL } from "@/lib/nav-config";
import { isOrgManager } from "@/lib/auth/guards";
import { SmDashboard } from "./sm-dashboard";
import { JmDashboard } from "./jm-dashboard";
import {
  getDepartmentDistribution,
  getTeamDistribution,
  getUpcomingEvents,
  getRecentActivity,
  getMembershipGrowth,
  getOrgActionItems,
  getDepartmentActionItems,
} from "@/lib/dashboard-data";
import { BarListCard } from "@/components/dashboard/bar-list-card";
import { UpcomingEventsCard } from "@/components/dashboard/upcoming-events-card";
import { ActionItemsCard } from "@/components/dashboard/action-items-card";
import { RecentActivityCard } from "@/components/dashboard/recent-activity-card";
import { MembershipGrowthChart } from "@/components/dashboard/membership-growth-chart";
import { BirthdaysToday } from "@/components/shared/birthdays-today";
import { getBirthdaysToday } from "@/lib/birthday";

function StatCard({ label, value, href }: { label: string; value: number; href?: string }) {
  const content = (
    <Card className="justify-between gap-4 p-4 transition-colors hover:border-primary/50">
      <span className="label-caps text-muted-foreground">{label}</span>
      <span className="font-sans text-4xl font-semibold tracking-tight text-foreground">
        {String(value).padStart(2, "0")}
      </span>
    </Card>
  );
  return href ? <Link href={href}>{content}</Link> : content;
}

type DashboardProps = { searchParams: Promise<{ view?: string }> };

// Every role sees today's birthdays above their own dashboard.
export default async function DashboardPage(props: DashboardProps) {
  const [birthdays, dashboard] = await Promise.all([getBirthdaysToday(), RoleDashboard(props)]);
  return (
    <div className="space-y-6">
      <BirthdaysToday people={birthdays} />
      {dashboard}
    </div>
  );
}

async function RoleDashboard({ searchParams }: DashboardProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const supabase = await createClient();

  if (user.role === "senior_manager") {
    const { view } = await searchParams;
    return <SmDashboard user={user} view={view === "all" ? "all" : "month"} />;
  }

  if (user.role === "junior_manager") {
    const { view } = await searchParams;
    return <JmDashboard user={user} view={view === "all" ? "all" : "month"} />;
  }

  if (user.role === "vice_president" && user.departmentIds.length > 0 && !isOrgManager(user)) {
    const departmentIds = user.departmentIds;
    const { count: smCount } = await supabase
      .from("users")
      .select("id", { count: "exact", head: true })
      .in("department_id", departmentIds)
      .eq("role", "senior_manager");

    const { data: teamIds } = await supabase
      .from("teams")
      .select("id")
      .in("department_id", departmentIds);

    const { count: jmCount } = teamIds && teamIds.length
      ? await supabase
          .from("team_members")
          .select("id", { count: "exact", head: true })
          .in(
            "team_id",
            teamIds.map((t) => t.id),
          )
          .eq("is_active", true)
      : { count: 0 };

    const [teamDistribution, upcomingEvents, actionItems, recentActivity, membershipGrowth] = await Promise.all([
      getTeamDistribution(supabase, departmentIds),
      getUpcomingEvents(supabase),
      getDepartmentActionItems(supabase, departmentIds),
      getRecentActivity(supabase, { limit: 5 }),
      getMembershipGrowth(supabase, { teamIds: (teamIds ?? []).map((t) => t.id), departmentIds }),
    ]);

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome, {user.full_name}</h1>
          <p className="label-caps mt-1 text-muted-foreground">
            {ROLE_LABEL[user.role]} · {user.departments.map((d) => d.name).join(", ")}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard label="Senior Managers" value={smCount ?? 0} href="/vp" />
          <StatCard label="Junior Managers" value={jmCount ?? 0} href="/vp" />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <BarListCard title="Team Distribution" bars={teamDistribution} />
          <UpcomingEventsCard events={upcomingEvents} />
          <ActionItemsCard items={actionItems} />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <RecentActivityCard items={recentActivity} />
          <MembershipGrowthChart points={membershipGrowth} />
        </div>
      </div>
    );
  }

  // administrator / lcp / pm_manager — org-wide summary
  const [
    { count: deptCount },
    { count: userCount },
    { count: teamCount },
    { count: jmCount },
    departmentDistribution,
    upcomingEvents,
    actionItems,
    recentActivity,
    membershipGrowth,
  ] = await Promise.all([
    supabase.from("departments").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase.from("users").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase.from("teams").select("id", { count: "exact", head: true }),
    supabase
      .from("team_members")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    getDepartmentDistribution(supabase),
    getUpcomingEvents(supabase),
    getOrgActionItems(supabase),
    getRecentActivity(supabase, { limit: 5 }),
    getMembershipGrowth(supabase),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Welcome, {user.full_name}</h1>
        <p className="label-caps mt-1 text-muted-foreground">{ROLE_LABEL[user.role]} · Organization-wide</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Departments" value={deptCount ?? 0} href="/organization/departments" />
        <StatCard label="Users" value={userCount ?? 0} href="/organization/users" />
        <StatCard label="Teams" value={teamCount ?? 0} href="/organization/hierarchy" />
        <StatCard label="Junior Managers" value={jmCount ?? 0} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <BarListCard title="Department Distribution" bars={departmentDistribution} />
        <UpcomingEventsCard events={upcomingEvents} />
        <ActionItemsCard items={actionItems} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <RecentActivityCard items={recentActivity} />
        <MembershipGrowthChart points={membershipGrowth} detailsHref="/membership-growth" />
      </div>
    </div>
  );
}
