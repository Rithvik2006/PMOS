import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { getLeaderboard, getStandingsPublic } from "@/lib/rewards-public-data";
import { currentPeriod, formatPeriod, shiftPeriod } from "@/lib/period";
import { NavSelect } from "../_components/nav-select";
import { MemberRow } from "../_components/member-row";
import { StandingsHidden } from "../_components/standings-hidden";

// Always render per request: whether standings are visible is an admin-toggled
// setting (rewards_settings), so a build-time snapshot would freeze the page
// in whatever state it was in at deploy.
export const dynamic = "force-dynamic";

function recentMonths(count: number): string[] {
  const months: string[] = [];
  let period = currentPeriod();
  for (let i = 0; i < count; i++) {
    months.push(period);
    period = shiftPeriod(period, -1);
  }
  return months;
}

export default async function RewardsLeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  if (!(await getStandingsPublic())) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">🏆 Leaderboard</h1>
          <p className="text-muted-foreground text-sm">Live standings — updated as recognition is awarded.</p>
        </div>
        <StandingsHidden />
      </div>
    );
  }

  const { period } = await searchParams;
  const isOverall = !period;
  const { members, departments, teams } = await getLeaderboard(period || undefined);
  const months = recentMonths(6);

  const periodOptions = [
    { value: "overall", label: "Overall (all time)", href: "/rewards/leaderboard" },
    ...months.map((m) => ({ value: m, label: formatPeriod(m), href: `/rewards/leaderboard?period=${m}` })),
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">🏆 Leaderboard</h1>
        <p className="text-muted-foreground text-sm">Live standings — updated as recognition is awarded.</p>
      </div>

      <NavSelect value={isOverall ? "overall" : period!} options={periodOptions} />

      <Tabs defaultValue="members">
        <TabsList>
          <TabsTrigger value="members">Members</TabsTrigger>
          <TabsTrigger value="teams">Teams</TabsTrigger>
          <TabsTrigger value="departments">Departments</TabsTrigger>
        </TabsList>

        <TabsContent value="members" className="space-y-2 pt-4">
          {members.length === 0 ? (
            <p className="text-muted-foreground p-6 text-center text-sm">No points recorded yet.</p>
          ) : (
            members
              .slice(0, 50)
              .map((m, i) => (
                <MemberRow
                  key={m.id}
                  rank={i + 1}
                  name={m.full_name}
                  subtitle={`${m.department_name ?? "—"} · ${m.entries_count} ${m.entries_count === 1 ? "entry" : "entries"}`}
                  points={m.total_points}
                  photoUrl={m.photo_url}
                />
              ))
          )}
        </TabsContent>

        <TabsContent value="teams" className="space-y-2 pt-4">
          {teams.length === 0 ? (
            <p className="text-muted-foreground p-6 text-center text-sm">No points recorded yet.</p>
          ) : (
            teams.map((t, i) => (
              <MemberRow
                key={t.id}
                rank={i + 1}
                name={t.name}
                subtitle={`${t.department_name ?? "—"} · led by ${t.leader_name}`}
                points={t.total_points}
                photoUrl={t.photo_url}
              />
            ))
          )}
        </TabsContent>

        <TabsContent value="departments" className="space-y-2 pt-4">
          {departments.length === 0 ? (
            <p className="text-muted-foreground p-6 text-center text-sm">No points recorded yet.</p>
          ) : (
            departments.map((d, i) => (
              <MemberRow
                key={d.id}
                rank={i + 1}
                name={d.name}
                subtitle={`${d.member_count} ${d.member_count === 1 ? "member" : "members"}`}
                points={d.total_points}
              />
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
