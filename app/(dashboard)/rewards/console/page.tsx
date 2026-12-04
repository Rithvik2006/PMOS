import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { isOrgManager as isStandingsManager } from "@/lib/auth/guards";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatPeriod } from "@/lib/period";
import { AwardPointsDialog } from "./award-dialog";
import { DeleteEntryButton, UnapproveButton } from "./approval-actions";
import { StandingsToggle } from "./standings-toggle";
import { EditEntryDialog } from "./edit-entry-dialog";
import type { Tables } from "@/lib/types/database.types";

const STATUS_VARIANT: Record<string, "success" | "warning" | "destructive"> = {
  approved: "success",
  pending: "warning",
  rejected: "destructive",
};

const DIRECT_AWARD_ROLES = ["vice_president", "lcp", "administrator", "pm_manager"];
const ENTRY_SELECT =
  "*, team_member:team_members(full_name), user:users!reward_entries_user_id_fkey(full_name), awarder:users!reward_entries_awarded_by_fkey(full_name, role), task:reward_tasks(name)";

export default async function RewardsConsolePage({
  searchParams,
}: {
  searchParams: Promise<{ entries?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "senior_manager" && user.role !== "administrator" && user.role !== "pm_manager" && user.role !== "lcp" && user.role !== "vice_president") {
    redirect("/dashboard");
  }

  const isOrgManager = user.role !== "senior_manager";
  const directOnly = (await searchParams).entries === "direct";
  const supabase = await createClient();

  // Only Administrator/LCP/PM Manager/VP of People Management can publish the
  // standings (narrower than isOrgManager above, which includes any VP).
  const canPublishStandings = isStandingsManager(user);
  const { data: settings } = canPublishStandings
    ? await supabase.from("rewards_settings").select("standings_public").eq("id", true).maybeSingle()
    : { data: null };

  // Tasks are the RnR metric parameters (Rewards > Metrics), in tab order
  // then parameter order, each carrying its point bands.
  const [{ data: tabsRaw }, { data: parametersRaw }] = await Promise.all([
    supabase.from("rnr_metric_tabs").select("id, label").order("tab_order"),
    supabase.from("rnr_metric_parameters").select("id, tab_id, name, max_points, bands").order("parameter_order"),
  ]);
  const tabLabelById = new Map((tabsRaw ?? []).map((t) => [t.id, t.label]));
  const tabOrder = new Map((tabsRaw ?? []).map((t, i) => [t.id, i]));
  const tasks = [...(parametersRaw ?? [])]
    .sort((a, b) => (tabOrder.get(a.tab_id) ?? 0) - (tabOrder.get(b.tab_id) ?? 0))
    .map((p) => {
      const bands = (p.bands as { points: number; label: string }[] | null) ?? [];
      return {
        id: p.id,
        name: p.name,
        category_name: tabLabelById.get(p.tab_id) ?? null,
        bands: bands.length > 0 ? bands : [{ points: p.max_points, label: "Default" }],
      };
    });

  let subjects: { id: string; full_name: string }[] = [];
  let pathAnchor = "";
  let entries: (Tables<"reward_entries"> & {
    subject_name: string;
    task_name: string | null;
    awarder: Pick<Tables<"users">, "full_name" | "role"> | null;
  })[] = [];

  function isDirectAward(entry: (typeof entries)[number]) {
    return entry.status === "approved" && entry.user_id !== null &&
      entry.team_member_id === null && entry.reviewed_by === entry.awarded_by &&
      (entry.user_id !== entry.awarded_by ||
        (entry.awarder !== null && DIRECT_AWARD_ROLES.includes(entry.awarder.role)));
  }

  const entryQuery = supabase.from("reward_entries").select(ENTRY_SELECT);
  if (directOnly) {
    entryQuery.eq("status", "approved").is("team_member_id", null).not("user_id", "is", null);
  }

  if (isOrgManager) {
    const { data: sms } = await supabase
      .from("users")
      .select("id, full_name, role")
      // PM Managers are Senior-Manager-tier, so they can be awarded points too.
      .in("role", ["senior_manager", "pm_manager"])
      .eq("is_active", true)
      .order("full_name");
    subjects = (sms ?? []).map((u) => ({
      id: u.id,
      full_name: u.role === "pm_manager" ? `${u.full_name} (PM Manager)` : u.full_name,
    }));
    pathAnchor = "org";

    const { data: rows } = await entryQuery
      .order("created_at", { ascending: false })
      .limit(50);
    entries = (rows ?? []).map((r) => ({
      ...r,
      subject_name: r.team_member?.full_name ?? r.user?.full_name ?? "—",
      task_name: r.task_label ?? r.task?.name ?? null,
    }));
  } else {
    const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", user.id).single();
    pathAnchor = team?.id ?? "";
    const { data: members } = team
      ? await supabase
          .from("team_members")
          .select("id, full_name")
          .eq("team_id", team.id)
          .eq("is_active", true)
          .order("full_name")
      : { data: [] };
    subjects = members ?? [];

    const memberIds = subjects.map((m) => m.id);
    const { data: rows } = await entryQuery
      .or(`team_member_id.in.(${memberIds.length > 0 ? memberIds.join(",") : "00000000-0000-0000-0000-000000000000"}),user_id.eq.${user.id}`)
      .order("created_at", { ascending: false })
      .limit(50);
    entries = (rows ?? []).map((r) => ({
      ...r,
      subject_name: r.team_member?.full_name ?? r.user?.full_name ?? "—",
      task_name: r.task_label ?? r.task?.name ?? null,
    }));
  }

  const visibleEntries = directOnly ? entries.filter(isDirectAward) : entries;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Rewards</h1>
          <p className="text-muted-foreground">
            {isOrgManager
              ? "Award points to any Senior Manager or PM Manager — no approval needed."
              : "Award points to your Junior Managers, or claim your own — pending until an org manager approves them."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isOrgManager && (
            <>
              <Link href="/rewards/console/approvals" className="text-primary text-sm hover:underline">
                Approvals
              </Link>
              <Link href="/rewards/console/metrics" className="text-primary text-sm hover:underline">
                Metrics
              </Link>
              <Link href="/rewards/console/peer-questions" className="text-primary text-sm hover:underline">
                Peer Recognition
              </Link>
              <Link href="/rewards" className="text-primary text-sm hover:underline">
                Public site
              </Link>
            </>
          )}
          {canPublishStandings && (
            <Link href="/rewards/console/standings" className="text-primary text-sm hover:underline">
              Standings
            </Link>
          )}
          {canPublishStandings && <StandingsToggle isPublic={settings?.standings_public ?? false} />}
          {!isOrgManager && (
            <AwardPointsDialog
              subjectType="sm"
              subjects={[{ id: user.id, full_name: user.full_name }]}
              tasks={tasks}
              pathAnchor={pathAnchor}
              selfClaim
            />
          )}
          <AwardPointsDialog
            subjectType={isOrgManager ? "sm" : "jm"}
            subjects={subjects}
            tasks={tasks}
            pathAnchor={pathAnchor}
          />
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle>Recent entries</CardTitle>
          <div className="flex gap-3 text-sm">
            <Link href="/rewards/console" aria-current={!directOnly ? "page" : undefined} className={!directOnly ? "font-semibold" : "text-primary hover:underline"}>
              All entries
            </Link>
            <Link href="/rewards/console?entries=direct" aria-current={directOnly ? "page" : undefined} className={directOnly ? "font-semibold" : "text-primary hover:underline"}>
              Direct awards
            </Link>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {visibleEntries.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">{directOnly ? "No recent direct awards." : "No points awarded yet."}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{isOrgManager ? "Senior / PM Manager" : "Junior Manager / you"}</TableHead>
                  <TableHead>Awarded by</TableHead>
                  <TableHead>Task</TableHead>
                  <TableHead>Points</TableHead>
                  <TableHead>Month</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Note</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleEntries.map((e) => {
                  // An org manager can delete any entry; a Senior Manager
                  // only their own still-pending JM submissions (matches
                  // the reward_entries_delete RLS policy exactly).
                  // Editing: an org manager can edit a Senior Manager's entry; a
                  // Senior Manager can edit their own award to a Junior Manager
                  // until an org manager reviews it (matches the
                  // reward_entries_update* RLS policies).
                  // A Senior Manager's own claim (user_id = awarded_by = them)
                  // is theirs to edit/delete until it's reviewed, like a JM award.
                  const ownPending = e.status === "pending" && e.awarded_by === user.id && (e.team_member_id !== null || e.user_id === user.id);
                  const canEdit = isOrgManager ? e.user_id !== null : ownPending;
                  const canDelete = isOrgManager || ownPending;
                  const directAward = isDirectAward(e);
                  const isSelfClaim = e.user_id !== null && e.user_id === e.awarded_by && !directAward;
                  return (
                    <TableRow key={e.id}>
                      <TableCell className="font-medium">
                        {e.subject_name}
                        {isSelfClaim && <span className="text-muted-foreground text-xs font-normal"> · own claim</span>}
                      </TableCell>
                      <TableCell>{e.awarder?.full_name ?? "—"}</TableCell>
                      <TableCell>{e.task_name ?? "Manual"}</TableCell>
                      <TableCell className={e.points < 0 ? "text-destructive" : "text-success"}>{e.points}</TableCell>
                      <TableCell>{formatPeriod(e.period)}</TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANT[e.status]}>{directAward ? "Auto-approved" : e.status}</Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground max-w-[220px] whitespace-normal break-words text-sm">{e.note ?? "—"}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {canEdit && (
                            <EditEntryDialog
                              key={`${e.id}|${e.points}|${e.period}|${e.note ?? ""}`}
                              id={e.id}
                              subjectName={e.subject_name}
                              points={e.points}
                              note={e.note}
                              period={e.period}
                              notifiesSubject={e.user_id !== null && e.user_id !== user.id}
                            />
                          )}
                          {isOrgManager && (e.team_member_id !== null || isSelfClaim) && e.status === "approved" && (
                            <UnapproveButton id={e.id} />
                          )}
                          {canDelete && <DeleteEntryButton id={e.id} />}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
