import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPeriod } from "@/lib/period";
import { BackLink } from "@/components/shared/back-link";
import { ApproveButton, RejectDialog } from "../approval-actions";

const ORG_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

export default async function RewardApprovalsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!ORG_MANAGER_ROLES.includes(user.role)) redirect("/rewards/console");

  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("reward_entries")
    .select(
      "*, team_member:team_members(full_name), awarder:users!reward_entries_awarded_by_fkey(full_name), task:reward_tasks(name)",
    )
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  // Every task a Senior Manager awarded to one Junior Manager in a single
  // submission shares a batch_id — group them back into one submission so
  // an org manager reviews and approves/rejects the whole thing at once,
  // seeing exactly what points make it up, rather than one row per task.
  type RewardEntryRow = NonNullable<typeof rows>[number];
  const batches = new Map<string, RewardEntryRow[]>();
  for (const r of rows ?? []) {
    if (!batches.has(r.batch_id)) batches.set(r.batch_id, []);
    batches.get(r.batch_id)!.push(r);
  }
  const submissions = [...batches.entries()].map(([batchId, entries]) => {
    const first = entries[0];
    return {
      batchId,
      memberName: first.team_member?.full_name ?? "—",
      awarderName: first.awarder?.full_name ?? "—",
      period: first.period,
      totalPoints: entries.reduce((sum, e) => sum + e.points, 0),
      items: entries,
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <BackLink href="/rewards/console" label="Back to Rewards" />
        <h1 className="text-2xl font-semibold tracking-tight">Reward Approvals</h1>
        <p className="text-muted-foreground">Points a Senior Manager awarded to their own Junior Managers.</p>
      </div>

      {submissions.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground p-6 text-sm">No pending submissions.</CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {submissions.map((s) => (
            <Card key={s.batchId}>
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle>{s.memberName}</CardTitle>
                  <p className="text-muted-foreground text-sm">
                    Awarded by {s.awarderName} · {formatPeriod(s.period)}
                  </p>
                </div>
                <div className="text-right">
                  <p className={`text-xl font-semibold ${s.totalPoints < 0 ? "text-destructive" : "text-success"}`}>
                    {s.totalPoints >= 0 ? "+" : ""}
                    {s.totalPoints}
                  </p>
                  <p className="text-muted-foreground text-xs">total points</p>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="divide-y rounded-md border">
                  {s.items.map((item) => (
                    <div key={item.id} className="px-3 py-2">
                      <div className="flex items-center justify-between text-sm">
                        <span>
                          {item.task_label ?? item.task?.name ?? "Manual amount"}
                          {item.multiplier !== 1 && (
                            <span className="text-muted-foreground"> × {item.multiplier}</span>
                          )}
                        </span>
                        <Badge variant={item.points < 0 ? "destructive" : "success"}>
                          {item.points >= 0 ? "+" : ""}
                          {item.points}
                        </Badge>
                      </div>
                      {item.note && <p className="text-muted-foreground mt-0.5 text-xs">{item.note}</p>}
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-end gap-2">
                  <ApproveButton batchId={s.batchId} />
                  <RejectDialog batchId={s.batchId} />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
