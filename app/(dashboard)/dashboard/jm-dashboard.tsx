import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { computeTeamMetrics } from "@/lib/team-metrics";
import { currentPeriod, formatPeriod } from "@/lib/period";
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

  const period = currentPeriod();
  const metrics = await computeTeamMetrics(supabase, member.team.id, [member], view === "month" ? period : undefined);
  const own = metrics.byMember[0];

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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <RateCard title="PDP Complete" value={own?.pdpPct ?? null} />
        <RateCard title="Target vs Achieved" value={own?.performancePct ?? null} />
        <RateCard title="Efficiency" value={own?.efficiencyPct ?? null} />
        <RateCard title="Engagement" value={own?.engagementPct ?? null} />
      </div>
    </div>
  );
}
