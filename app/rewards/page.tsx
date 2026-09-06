import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getLeaderboard } from "@/lib/rewards-public-data";

export default async function RewardsFrameworkPage() {
  const { members } = await getLeaderboard();
  const top3 = members.slice(0, 3);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">2026–27 Rewards & Recognition Framework</h1>
        <p className="text-muted-foreground mt-2">
          How Senior Managers and Junior Managers earn recognition across the year.
        </p>
      </div>

      {top3.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Current Top 3 (overall)</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-4">
            {top3.map((m, i) => (
              <div key={m.id} className="flex flex-1 min-w-[160px] items-center gap-3 rounded-md border p-3">
                <Badge variant={i === 0 ? "success" : "secondary"}>#{i + 1}</Badge>
                <div>
                  <p className="font-medium">{m.full_name}</p>
                  <p className="text-muted-foreground text-xs">
                    {m.department_name ?? "—"} · {m.total_points} pts
                  </p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Monthly routine</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            <p>
              Senior Managers award points to their own Junior Managers throughout the month for completed tasks
              and standout moments. Every award needs sign-off from an Administrator, LCP, PM Manager, or Vice
              President before it counts toward the leaderboard.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Quarterly routine</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            <p>
              Every quarter, the top performers — by individual and by department — are recognized publicly.
              See the <Link href="/rewards/recognitions" className="text-primary hover:underline">Recognitions</Link>{" "}
              page for the current standings.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Semester-end routine</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            <p>
              At the end of each semester, cumulative totals decide the semester's top performers, celebrated
              alongside the regular monthly and quarterly recognitions.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Cross-department points</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            <p>
              Points earned for cross-department collaboration count toward both the individual's and their
              department's totals, encouraging work that benefits more than one team.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Free Exchange criteria</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          <p>
            Administrators, LCP, PM Managers, and Vice Presidents can also award points directly to Senior
            Managers — these count immediately, with no approval step, recognizing leadership contributions
            org-wide.
          </p>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-3">
        <Link href="/rewards/leaderboard" className="text-primary text-sm hover:underline">
          View the live leaderboard →
        </Link>
        <Link href="/rewards/peer" className="text-primary text-sm hover:underline">
          Recognize a teammate →
        </Link>
      </div>
    </div>
  );
}
