import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPeriod } from "@/lib/period";
import { BackLink } from "@/components/shared/back-link";
import {
  ApproveButton,
  ApproveAllButton,
  ApproveSelectedDialog,
  RejectDialog,
  RejectedEntryActions,
  UnapproveButton,
} from "../approval-actions";

const ORG_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

function signed(n: number) {
  return `${n >= 0 ? "+" : ""}${n}`;
}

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
    // Org managers' own awards to Senior Managers are never pending; what's
    // here is SM → JM awards and SMs' claims for themselves.
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  // Recently approved awards that went through approval (last 60 days) — SM
  // → JM awards and SMs' own claims — so a mistaken approval can be undone.
  const since = new Date();
  since.setDate(since.getDate() - 60);
  const sinceIso = since.toISOString();
  const { data: approvedRows } = await supabase
    .from("reward_entries")
    .select(
      "*, team_member:team_members(full_name), awarder:users!reward_entries_awarded_by_fkey(full_name), task:reward_tasks(name)",
    )
    .eq("status", "approved")
    .gte("reviewed_at", sinceIso)
    .order("reviewed_at", { ascending: false })
    .limit(300);

  // Recently rejected awards (last 60 days), so a rejection made by mistake,
  // or one that has since been sorted out, can be approved after all.
  const { data: rejectedRows } = await supabase
    .from("reward_entries")
    .select(
      "*, team_member:team_members(full_name), awarder:users!reward_entries_awarded_by_fkey(full_name), task:reward_tasks(name)",
    )
    .eq("status", "rejected")
    .gte("reviewed_at", sinceIso)
    .order("reviewed_at", { ascending: false })
    .limit(300);

  // Pending awards grouped Team Leader -> Junior Manager -> submission. Every
  // task a Senior Manager awarded to one Junior Manager in a single
  // submission shares a batch_id, so a submission is still approved/rejected
  // as a whole — it's just found under its Team Leader and Junior Manager now
  // instead of in one long flat list.
  type RewardEntryRow = NonNullable<typeof rows>[number];
  type Submission = {
    batchId: string;
    period: string;
    createdAt: string;
    photoUrl: string | null;
    totalPoints: number;
    items: RewardEntryRow[];
  };
  type MemberGroup = { memberId: string; name: string; submissions: Submission[]; totalPoints: number };
  type TeamLeaderGroup = {
    awarderId: string;
    name: string;
    members: Map<string, MemberGroup>;
    batchIds: string[];
    totalPoints: number;
  };

  const batches = new Map<string, RewardEntryRow[]>();
  for (const r of rows ?? []) {
    if (!batches.has(r.batch_id)) batches.set(r.batch_id, []);
    batches.get(r.batch_id)!.push(r);
  }

  const teamLeaders = new Map<string, TeamLeaderGroup>();
  for (const [batchId, entries] of batches) {
    const first = entries[0];
    const submission: Submission = {
      batchId,
      period: first.period,
      createdAt: first.created_at,
      photoUrl: entries.find((e) => e.photo_url)?.photo_url ?? null,
      totalPoints: entries.reduce((sum, e) => sum + e.points, 0),
      items: entries,
    };

    let tl = teamLeaders.get(first.awarded_by);
    if (!tl) {
      tl = {
        awarderId: first.awarded_by,
        name: first.awarder?.full_name ?? "—",
        members: new Map(),
        batchIds: [],
        totalPoints: 0,
      };
      teamLeaders.set(first.awarded_by, tl);
    }
    // An SM's claim for themselves sits under their own name as "Own points".
    const memberId = first.team_member_id ?? `self:${first.awarded_by}`;
    let member = tl.members.get(memberId);
    if (!member) {
      member = {
        memberId,
        name: first.team_member?.full_name ?? `${first.awarder?.full_name ?? "—"} — own points`,
        submissions: [],
        totalPoints: 0,
      };
      tl.members.set(memberId, member);
    }
    member.submissions.push(submission);
    member.totalPoints += submission.totalPoints;
    tl.batchIds.push(batchId);
    tl.totalPoints += submission.totalPoints;
  }

  const groups = [...teamLeaders.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((tl) => ({
      ...tl,
      members: [...tl.members.values()].sort((a, b) => a.name.localeCompare(b.name)),
    }));
  const totalSubmissions = batches.size;

  // Same Team Leader -> Junior Manager grouping for the approved and
  // rejected lists.
  function groupReviewed(entries: NonNullable<typeof approvedRows>) {
    const byTl = new Map<string, { name: string; members: Map<string, { name: string; entries: NonNullable<typeof approvedRows> }> }>();
    for (const r of entries) {
      let tl = byTl.get(r.awarded_by);
      if (!tl) {
        tl = { name: r.awarder?.full_name ?? "—", members: new Map() };
        byTl.set(r.awarded_by, tl);
      }
      const memberId = r.team_member_id ?? `self:${r.awarded_by}`;
      let m = tl.members.get(memberId);
      if (!m) {
        m = { name: r.team_member?.full_name ?? `${r.awarder?.full_name ?? "—"} — own points`, entries: [] };
        tl.members.set(memberId, m);
      }
      m.entries.push(r);
    }
    return [...byTl.entries()]
      .sort((a, b) => a[1].name.localeCompare(b[1].name))
      .map(([id, tl]) => ({
        id,
        name: tl.name,
        members: [...tl.members.entries()]
          .sort((a, b) => a[1].name.localeCompare(b[1].name))
          .map(([memberId, m]) => ({ memberId, ...m })),
      }));
  }
  // Only entries that went through approval: SM → JM awards and SMs' own
  // claims (not org managers' direct awards to Senior Managers).
  const reviewedRows = (approvedRows ?? []).filter((r) => r.team_member_id !== null || r.user_id === r.awarded_by);
  const approvedGroups = groupReviewed(reviewedRows);
  const rejectedGroups = groupReviewed(rejectedRows ?? []);
  const rejectedCount = (rejectedRows ?? []).length;

  return (
    <div className="space-y-6">
      <div>
        <BackLink href="/rewards/console" label="Back to Rewards" />
        <h1 className="text-2xl font-semibold tracking-tight">Reward Approvals</h1>
        <p className="text-muted-foreground">
          Points Senior Managers awarded to their Junior Managers or claimed for themselves
          {totalSubmissions > 0 &&
            ` — ${totalSubmissions} pending submission${totalSubmissions === 1 ? "" : "s"} from ${groups.length} Team Leader${groups.length === 1 ? "" : "s"}`}
          .
        </p>
      </div>

      {groups.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground p-6 text-sm">No pending submissions.</CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {groups.map((tl) => (
            <Card key={tl.awarderId}>
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle>{tl.name}</CardTitle>
                  <p className="text-muted-foreground text-sm">
                    {tl.members.length} {tl.members.length === 1 ? "person" : "people"} · {tl.batchIds.length}{" "}
                    submission{tl.batchIds.length === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className={`text-xl font-semibold ${tl.totalPoints < 0 ? "text-destructive" : "text-success"}`}>
                      {signed(tl.totalPoints)}
                    </p>
                    <p className="text-muted-foreground text-xs">total points</p>
                  </div>
                  {tl.batchIds.length > 1 && (
                    <ApproveAllButton
                      batchIds={tl.batchIds}
                      teamLeaderName={tl.name}
                      totalPoints={tl.totalPoints}
                    />
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {tl.members.map((member) => (
                  <section key={member.memberId} className="space-y-2 rounded-lg border p-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-medium">{member.name}</h3>
                      <span
                        className={`text-sm font-medium ${member.totalPoints < 0 ? "text-destructive" : "text-success"}`}
                      >
                        {signed(member.totalPoints)} pts
                      </span>
                    </div>

                    {member.submissions.map((s) => (
                      <div key={s.batchId} className="space-y-2 rounded-md bg-muted/40 p-2">
                        <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span>
                            {formatPeriod(s.period)} · submitted{" "}
                            {new Date(s.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                            {s.photoUrl && (
                              <>
                                {" · "}
                                <a
                                  href={s.photoUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-primary hover:underline"
                                >
                                  Event photo
                                </a>
                              </>
                            )}
                          </span>
                          <span className={s.totalPoints < 0 ? "text-destructive" : "text-success"}>
                            {signed(s.totalPoints)} total
                          </span>
                        </div>

                        <div className="divide-y rounded-md border bg-background">
                          {s.items.map((item) => (
                            <div key={item.id} className="px-3 py-2">
                              <div className="flex items-center justify-between gap-2 text-sm">
                                <span>
                                  {item.task_label ?? item.task?.name ?? "Manual amount"}
                                  {item.multiplier !== 1 && (
                                    <span className="text-muted-foreground"> × {item.multiplier}</span>
                                  )}
                                </span>
                                <Badge variant={item.points < 0 ? "destructive" : "success"}>{signed(item.points)}</Badge>
                              </div>
                              {item.note && <p className="text-muted-foreground mt-0.5 text-xs">{item.note}</p>}
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          {s.items.length > 1 || s.items.some((i) => i.multiplier > 1) ? (
                            <ApproveSelectedDialog
                              key={s.items.map((i) => i.id).join(",")}
                              memberName={member.name}
                              periodLabel={formatPeriod(s.period)}
                              items={s.items.map((i) => ({
                                id: i.id,
                                label: i.task_label ?? i.task?.name ?? "Manual amount",
                                points: i.points,
                                note: i.note,
                                multiplier: i.multiplier,
                              }))}
                            />
                          ) : (
                            <ApproveButton batchId={s.batchId} />
                          )}
                          <RejectDialog batchId={s.batchId} />
                        </div>
                      </div>
                    ))}
                  </section>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {approvedGroups.length > 0 && (
        <details className="rounded-lg border">
          <summary className="cursor-pointer px-4 py-3 font-medium">
            Recently approved
            <span className="text-muted-foreground ml-2 text-sm font-normal">
              last 60 days · {reviewedRows.length} entr{reviewedRows.length === 1 ? "y" : "ies"} — unapprove
              to move one back to pending
            </span>
          </summary>
          <div className="space-y-4 border-t p-4">
            {approvedGroups.map((tl) => (
              <div key={tl.id} className="space-y-2">
                <h3 className="font-medium">{tl.name}</h3>
                {tl.members.map((member) => (
                  <section key={member.memberId} className="space-y-1 rounded-lg border p-3">
                    <h4 className="text-sm font-medium">{member.name}</h4>
                    <div className="divide-y rounded-md border">
                      {member.entries.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-3 px-3 py-2">
                          <div className="min-w-0 flex-1 text-sm">
                            <span>
                              {item.task_label ?? item.task?.name ?? "Manual amount"}
                              {item.multiplier !== 1 && (
                                <span className="text-muted-foreground"> × {item.multiplier}</span>
                              )}
                            </span>
                            <span className="text-muted-foreground block text-xs">
                              {formatPeriod(item.period)}
                              {item.reviewed_at &&
                                ` · approved ${new Date(item.reviewed_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}
                              {item.note && ` · ${item.note}`}
                            </span>
                          </div>
                          <Badge variant={item.points < 0 ? "destructive" : "success"}>{signed(item.points)}</Badge>
                          <UnapproveButton id={item.id} />
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ))}
          </div>
        </details>
      )}

      {rejectedGroups.length > 0 && (
        <details className="rounded-lg border">
          <summary className="cursor-pointer px-4 py-3 font-medium">
            Recently rejected
            <span className="text-muted-foreground ml-2 text-sm font-normal">
              last 60 days · {rejectedCount} entr{rejectedCount === 1 ? "y" : "ies"} — approve one after all, or move
              it back to pending
            </span>
          </summary>
          <div className="space-y-4 border-t p-4">
            {rejectedGroups.map((tl) => (
              <div key={tl.id} className="space-y-2">
                <h3 className="font-medium">{tl.name}</h3>
                {tl.members.map((member) => (
                  <section key={member.memberId} className="space-y-1 rounded-lg border p-3">
                    <h4 className="text-sm font-medium">{member.name}</h4>
                    <div className="divide-y rounded-md border">
                      {member.entries.map((item) => (
                        <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
                          <div className="min-w-0 flex-1 text-sm">
                            <span>
                              {item.task_label ?? item.task?.name ?? "Manual amount"}
                              {item.multiplier !== 1 && (
                                <span className="text-muted-foreground"> × {item.multiplier}</span>
                              )}
                            </span>
                            <span className="text-muted-foreground block text-xs">
                              {formatPeriod(item.period)}
                              {item.reviewed_at &&
                                ` · rejected ${new Date(item.reviewed_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}
                              {item.note && ` · ${item.note}`}
                            </span>
                            {item.rejection_reason && (
                              <span className="text-destructive block text-xs">Reason: {item.rejection_reason}</span>
                            )}
                          </div>
                          <Badge variant={item.points < 0 ? "destructive" : "success"}>{signed(item.points)}</Badge>
                          <RejectedEntryActions id={item.id} />
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
