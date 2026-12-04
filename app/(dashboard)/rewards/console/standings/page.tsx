import { redirect } from "next/navigation";
import { EyeOff } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager as isStandingsManager } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { getLeaderboard } from "@/lib/rewards-public-data";
import { currentPeriod, formatPeriod, shiftPeriod } from "@/lib/period";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { BackLink } from "@/components/shared/back-link";
import { NavSelect } from "@/app/rewards/_components/nav-select";
import { MemberRow } from "@/app/rewards/_components/member-row";
import { StandingsToggle } from "../standings-toggle";
import { StoryDownload } from "./story-download";

// The real standings, for the people who decide when they go public
// (Administrator, LCP, PM Manager, VP of People Management). It shows the
// same approved points as the public Leaderboard whether or not the public
// pages are showing them, so the standings can be checked before release.

function recentMonths(count: number): string[] {
  const months: string[] = [];
  let period = currentPeriod();
  for (let i = 0; i < count; i++) {
    months.push(period);
    period = shiftPeriod(period, -1);
  }
  return months;
}

export default async function PrivateStandingsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isStandingsManager(user)) redirect("/rewards/console");

  const { period: rawPeriod } = await searchParams;
  const months = recentMonths(12);
  // Only months offered in the list; anything else falls back to all time.
  const period = rawPeriod && months.includes(rawPeriod) ? rawPeriod : undefined;

  const supabase = await createClient();
  const [{ data: settings }, { members, departments, teams }] = await Promise.all([
    supabase.from("rewards_settings").select("standings_public").eq("id", true).maybeSingle(),
    getLeaderboard(period),
  ]);
  const isPublic = settings?.standings_public ?? false;

  const periodOptions = [
    { value: "overall", label: "Overall (all time)", href: "/rewards/console/standings" },
    ...months.map((m) => ({ value: m, label: formatPeriod(m), href: `/rewards/console/standings?period=${m}` })),
  ];
  const empty = <p className="text-muted-foreground p-6 text-center text-sm">No approved points for this period.</p>;

  return (
    <div className="space-y-6">
      <BackLink href="/rewards/console" label="Rewards" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Standings</h1>
          <p className="text-muted-foreground text-sm">
            The real leaderboard from approved points. Only you and the others who can publish standings see this page.
          </p>
        </div>
        <StandingsToggle isPublic={isPublic} />
      </div>

      <div
        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${isPublic ? "border-success/40 bg-success/10" : "bg-muted/40"}`}
      >
        {!isPublic && <EyeOff className="text-muted-foreground size-4 shrink-0" />}
        {isPublic
          ? "The public Leaderboard and Recognitions pages are showing these standings."
          : "Hidden from the public pages. Turn on “Make standings public” when you're ready to release them."}
      </div>

      <div className="flex flex-wrap items-start gap-3">
        <NavSelect value={period ?? "overall"} options={periodOptions} />
        <StoryDownload
          key={period ?? "overall"}
          month={period ? formatPeriod(period).split(" ")[0] : "Overall"}
          period={period ? period.slice(0, 7) : "overall"}
          members={members.slice(0, 5).map((member) => ({
            name: member.full_name,
            points: member.total_points,
            photoUrl: member.photo_url,
            department: member.department_name,
          }))}
          memberCount={members.length}
        />
      </div>

      <Tabs defaultValue="members">
        <TabsList>
          <TabsTrigger value="members">Members ({members.length})</TabsTrigger>
          <TabsTrigger value="teams">Teams ({teams.length})</TabsTrigger>
          <TabsTrigger value="departments">Departments ({departments.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="members" className="space-y-2 pt-4">
          {members.length === 0
            ? empty
            : members.map((m, i) => (
                <MemberRow
                  key={m.id}
                  rank={i + 1}
                  name={m.full_name}
                  subtitle={`${m.subject_type === "sm" ? "Senior Manager" : "Junior Manager"} · ${m.department_name ?? "—"} · ${m.entries_count} ${m.entries_count === 1 ? "entry" : "entries"}`}
                  points={m.total_points}
                  photoUrl={m.photo_url}
                />
              ))}
        </TabsContent>

        <TabsContent value="teams" className="space-y-2 pt-4">
          {teams.length === 0
            ? empty
            : teams.map((t, i) => (
                <MemberRow
                  key={t.id}
                  rank={i + 1}
                  name={t.name}
                  subtitle={`${t.department_name ?? "—"} · led by ${t.leader_name}`}
                  points={t.total_points}
                  photoUrl={t.photo_url}
                />
              ))}
        </TabsContent>

        <TabsContent value="departments" className="space-y-2 pt-4">
          {departments.length === 0
            ? empty
            : departments.map((d, i) => (
                <MemberRow
                  key={d.id}
                  rank={i + 1}
                  name={d.name}
                  subtitle={`${d.member_count} ${d.member_count === 1 ? "member" : "members"}`}
                  points={d.total_points}
                />
              ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
