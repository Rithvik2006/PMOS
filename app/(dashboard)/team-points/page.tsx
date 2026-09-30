import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AwardPointsDialog, DeleteEntryButton, PointsBadge, RuleDialog, RuleRowActions } from "./team-points-dialogs";

export default async function TeamPointsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "senior_manager") redirect("/dashboard");

  const supabase = await createClient();
  const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", user.id).single();

  const [{ data: members }, { data: rules }, { data: entries }] = team
    ? await Promise.all([
        supabase.from("team_members").select("id, full_name").eq("team_id", team.id).eq("is_active", true).order("full_name"),
        supabase.from("sm_point_rules").select("id, name, points, is_active").eq("team_id", team.id).order("created_at"),
        supabase
          .from("sm_point_entries")
          .select("id, team_member_id, label, points, note, awarded_on, created_at")
          .eq("team_id", team.id)
          .order("awarded_on", { ascending: false })
          .order("created_at", { ascending: false }),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];

  const memberList = members ?? [];
  const ruleList = rules ?? [];
  const entryList = entries ?? [];
  const nameById = new Map(memberList.map((m) => [m.id, m.full_name]));

  const totals = new Map<string, { total: number; count: number }>();
  for (const e of entryList) {
    const t = totals.get(e.team_member_id) ?? { total: 0, count: 0 };
    t.total += e.points;
    t.count += 1;
    totals.set(e.team_member_id, t);
  }
  const board = memberList
    .map((m) => ({ ...m, total: totals.get(m.id)?.total ?? 0, count: totals.get(m.id)?.count ?? 0 }))
    .sort((a, b) => b.total - a.total || a.full_name.localeCompare(b.full_name));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Unofficial Team Points</h1>
          <p className="text-muted-foreground">
            Your own points system to motivate and hold your team accountable. You set the rules.
          </p>
        </div>
        {memberList.length > 0 && <AwardPointsDialog members={memberList} rules={ruleList} />}
      </div>

      <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
        Unofficial: these points are only for you and your team. They are not part of Rewards &amp; Recognition and
        don&apos;t affect any official score.
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Leaderboard</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {board.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No active Junior Managers on your team yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Junior Manager</TableHead>
                  <TableHead>Points</TableHead>
                  <TableHead>Entries</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {board.map((m, i) => (
                  <TableRow key={m.id}>
                    <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                    <TableCell className="font-medium">{m.full_name}</TableCell>
                    <TableCell className="text-base">
                      <PointsBadge points={m.total} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">{m.count}</TableCell>
                    <TableCell className="text-right">
                      <AwardPointsDialog
                        members={memberList}
                        rules={ruleList}
                        preselectedMemberId={m.id}
                        triggerLabel="Give / deduct"
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Your rules</CardTitle>
          <RuleDialog />
        </CardHeader>
        <CardContent className="p-0">
          {ruleList.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">
              No rules yet. Add things like &ldquo;Completed weekly task +5&rdquo; or &ldquo;Late to meeting -2&rdquo;,
              or just give one-off points.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rule</TableHead>
                  <TableHead>Points</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ruleList.map((r) => (
                  <TableRow key={r.id} className={r.is_active ? undefined : "opacity-50"}>
                    <TableCell className="font-medium">
                      {r.name}
                      {!r.is_active && <span className="text-muted-foreground"> (hidden)</span>}
                    </TableCell>
                    <TableCell>
                      <PointsBadge points={r.points} />
                    </TableCell>
                    <TableCell>
                      <RuleRowActions rule={r} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">History</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {entryList.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">Nothing awarded yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Junior Manager</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Points</TableHead>
                  <TableHead className="text-right"> </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entryList.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="text-muted-foreground">{e.awarded_on}</TableCell>
                    <TableCell className="font-medium">{nameById.get(e.team_member_id) ?? "Former member"}</TableCell>
                    <TableCell>
                      {e.label}
                      {e.note && <span className="text-muted-foreground"> ({e.note})</span>}
                    </TableCell>
                    <TableCell>
                      <PointsBadge points={e.points} />
                    </TableCell>
                    <TableCell className="text-right">
                      <DeleteEntryButton id={e.id} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
