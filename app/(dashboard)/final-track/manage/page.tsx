import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { canManageFinalTrack } from "@/lib/final-track/access";
import { listFinalTrackParticipants } from "@/lib/final-track/participants";
import { groups } from "@/lib/final-track/model";
import { loadFinalTrack } from "@/lib/final-track/store";
import { AwardForm, MetricForm } from "./forms";

export const metadata = { title: "Manage The Final Track" };

export default async function ManageFinalTrack() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?redirectTo=/final-track/manage");
  if (!canManageFinalTrack(user)) notFound();
  const [{ campaign }, participants] = await Promise.all([loadFinalTrack(), listFinalTrackParticipants()]);
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Manage The Final Track</h1>
          <p className="text-muted-foreground mt-1 text-sm">Metrics and awarded points appear on the public campaign page.</p>
        </div>
        <Link href="/final-track" className={buttonVariants({ variant: "outline" })}>View public page</Link>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        <Card><CardHeader><CardTitle>Award points</CardTitle></CardHeader><CardContent>
          <AwardForm participants={participants} metrics={campaign.metrics} />
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Add a metric</CardTitle></CardHeader><CardContent><MetricForm /></CardContent></Card>
      </div>
      <Card>
        <CardHeader><CardTitle>Campaign metrics</CardTitle>
          <p className="text-muted-foreground text-sm">Changes to point values apply to future awards.</p>
        </CardHeader>
        <CardContent className="grid gap-5 md:grid-cols-2">
          {groups.map((group) => <section key={group.id}>
            <h2 className="mb-2 font-medium">{group.title}</h2>
            {campaign.metrics.filter((metric) => metric.group === group.id).map((metric) => (
              <details className="border-b py-2 text-sm" key={metric.id}>
                <summary className="cursor-pointer">{metric.name} · {metric.points} pts</summary>
                <div className="py-3"><MetricForm metric={metric} /></div>
              </details>
            ))}
          </section>)}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Recent awards</CardTitle></CardHeader>
        <CardContent>
          {campaign.awards.length ? <ul className="divide-y text-sm">
            {campaign.awards.slice(0, 30).map((award) => <li key={award.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3">
              <span><strong>{award.participant.name}</strong> · {award.metricName} × {award.quantity}</span>
              <span className="font-medium tabular-nums">+{award.points.toLocaleString("en-IN")} pts</span>
            </li>)}
          </ul> : <p className="text-muted-foreground text-sm">No points awarded yet.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
