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
const PAGE_SIZE = 50;
const ENTRY_SELECT =
  "*, team_member:team_members(full_name), user:users!reward_entries_user_id_fkey(full_name), awarder:users!reward_entries_awarded_by_fkey(full_name, role), task:reward_tasks(name)";

export default async function RewardsConsolePage({
  searchParams,
}: {
  searchParams: Promise<{ entries?: string; page?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "senior_manager" && user.role !== "administrator" && user.role !== "pm_manager" && user.role !== "lcp" && user.role !== "vice_president") {
    redirect("/dashboard");
  }

  const isOrgManager = user.role !== "senior_manager";
  const viewerId = user.id;
  const { entries: entryFilter, page: rawPage } = await searchParams;
  const directOnly = entryFilter === "direct";
  const requestedPage = Number(rawPage);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= Number.MAX_SAFE_INTEGER / PAGE_SIZE
    ? requestedPage
    : 1;
  const firstEntry = (page - 1) * PAGE_SIZE;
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
  type HistoryEntry = Tables<"reward_entries"> & {
    awarder: Pick<Tables<"users">, "full_name" | "role"> | null;
  };

  function isDirectAward(entry: HistoryEntry) {
    return entry.status === "approved" && entry.user_id !== null &&
      entry.team_member_id === null && entry.reviewed_by === entry.awarded_by &&
      (entry.user_id !== entry.awarded_by ||
        (entry.awarder !== null && DIRECT_AWARD_ROLES.includes(entry.awarder.role)));
  }

  let memberIds: string[] = [];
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
  } else {
    const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", user.id).single();
    pathAnchor = team?.id ?? "";
    const { data: members } = team
      ? await supabase
          .from("team_members")
          .select("id, full_name, is_active")
          .eq("team_id", team.id)
          .order("full_name")
      : { data: [] };
    subjects = (members ?? []).filter((member) => member.is_active);
    memberIds = (members ?? []).map((member) => member.id);
  }

  async function loadEntries(offset: number, size: number) {
    const query = supabase.from("reward_entries").select(ENTRY_SELECT);
    if (!isOrgManager) {
      if (memberIds.length > 0) {
        query.or(`team_member_id.in.(${memberIds.join(",")}),user_id.eq.${viewerId}`);
      } else {
        query.eq("user_id", viewerId);
      }
    }
    if (directOnly) {
      query.eq("status", "approved").is("team_member_id", null).not("user_id", "is", null);
    }
    const { data, error } = await query
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + size - 1);
    if (error) throw new Error("Could not load rewards history.");
    return data;
  }

  let entries: Awaited<ReturnType<typeof loadEntries>> = [];
  if (directOnly) {
    // Direct awards compare reviewer and awarder columns. Count matching rows
    // before splitting pages so self-claims cannot leave gaps in the history.
    const batchSize = 200;
    let matched = 0;
    for (let offset = 0; entries.length <= PAGE_SIZE; offset += batchSize) {
      const batch = await loadEntries(offset, batchSize);
      const directAwards = batch.filter(isDirectAward);
      entries.push(...directAwards.slice(
        Math.max(0, firstEntry - matched),
        firstEntry + PAGE_SIZE + 1 - matched,
      ));
      matched += directAwards.length;
      if (batch.length < batchSize) break;
    }
  } else {
    entries = await loadEntries(firstEntry, PAGE_SIZE + 1);
  }

  const hasOlder = entries.length > PAGE_SIZE;
  const visibleEntries = entries.slice(0, PAGE_SIZE);
  function historyPage(target: number) {
    return `/rewards/console?${directOnly ? "entries=direct&" : ""}page=${target}#award-history`;
  }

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

      <Card id="award-history">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle>Award history</CardTitle>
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
            <p className="text-muted-foreground p-6 text-sm">
              {page > 1 ? "No entries on this page." : directOnly ? "No direct awards yet." : "No points awarded yet."}
            </p>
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
                  const subjectName = e.team_member?.full_name ?? e.user?.full_name ?? "—";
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
                        {subjectName}
                        {isSelfClaim && <span className="text-muted-foreground text-xs font-normal"> · own claim</span>}
                      </TableCell>
                      <TableCell>{e.awarder?.full_name ?? "—"}</TableCell>
                      <TableCell>{e.task_label ?? e.task?.name ?? "Manual"}</TableCell>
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
                              subjectName={subjectName}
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
          {(page > 1 || hasOlder) && (
            <nav aria-label="Award history pages" className="flex items-center justify-between gap-3 border-t px-6 py-4 text-sm">
              <span className="text-muted-foreground">Page {page}</span>
              <div className="flex gap-4">
                {page > 1 && <Link className="text-primary hover:underline" href={historyPage(page - 1)}>Newer entries</Link>}
                {hasOlder && <Link className="text-primary hover:underline" href={historyPage(page + 1)}>Older entries</Link>}
              </div>
            </nav>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
