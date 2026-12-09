import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { canManageFinalTrack } from "@/lib/final-track/access";
import { listFinalTrackParticipants } from "@/lib/final-track/participants";
import { groups } from "@/lib/final-track/model";
import { loadFinalTrack } from "@/lib/final-track/store";
import { AwardForm, MetricForm, RevokeAwardForm } from "./forms";

export const metadata = { title: "Manage The Final Track" };

const AWARDS_PER_PAGE = 30;

export default async function ManageFinalTrack({ searchParams }: { searchParams: Promise<{ awardsPage?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?redirectTo=/final-track/manage");
  if (!canManageFinalTrack(user)) notFound();
  const [{ campaign }, participants, { awardsPage }] = await Promise.all([loadFinalTrack(), listFinalTrackParticipants(), searchParams]);
  const requestedPage = Number(awardsPage);
  const totalPages = Math.max(1, Math.ceil(campaign.awards.length / AWARDS_PER_PAGE));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, totalPages) : 1;
  const start = (page - 1) * AWARDS_PER_PAGE;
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
      <Card id="award-history">
        <CardHeader><CardTitle>Award history</CardTitle></CardHeader>
        <CardContent>
          {campaign.awards.length ? <ul className="divide-y text-sm">
            {campaign.awards.slice(start, start + AWARDS_PER_PAGE).map((award) => <li key={award.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <span><strong>{award.participant.name}</strong> · {award.metricName} × {award.quantity}</span>
              <div className="flex flex-wrap items-center gap-3">
                {award.revoked ? (
                  <span className="text-muted-foreground">Revoked · {award.points.toLocaleString("en-IN")} pts</span>
                ) : (<>
                  <span className="font-medium tabular-nums">+{award.points.toLocaleString("en-IN")} pts</span>
                  <RevokeAwardForm awardId={award.id} member={award.participant.name} points={award.points} />
                </>)}
              </div>
            </li>)}
          </ul> : <p className="text-muted-foreground text-sm">No points awarded yet.</p>}
          {totalPages > 1 && <nav aria-label="Award history pages" className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <span className="text-muted-foreground">Page {page} of {totalPages}</span>
            {page > 1 && <Link className="text-primary hover:underline" href={`?awardsPage=${page - 1}#award-history`}>Newer awards</Link>}
            {page < totalPages && <Link className="text-primary hover:underline" href={`?awardsPage=${page + 1}#award-history`}>Older awards</Link>}
          </nav>}
        </CardContent>
      </Card>
    </div>
  );
}
