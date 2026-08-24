import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { ActivityLogFilters } from "./activity-log-filters";
import { ActivityLogRow } from "./activity-log-row";

const PAGE_SIZE = 50;

export default async function ActivityLogPage({
  searchParams,
}: {
  searchParams: Promise<{ module?: string; page?: string; record?: string }>;
}) {
  const { module, page: pageParam, record } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const page = Math.max(1, parseInt(pageParam ?? "1", 10) || 1);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const supabase = await createClient();

  // Senior Managers only see activity attributed to their own team —
  // activity_logs.team_leader_id already tags every row with the owning
  // SM (whether the actor was the SM or one of their Junior Managers),
  // so this one filter covers "their own activity + their team's".
  const scopeToOwnTeam = user.role === "senior_manager";

  const [{ data: modules }, logsQuery] = await Promise.all([
    (() => {
      let query = supabase.from("activity_logs").select("module").order("module");
      if (scopeToOwnTeam) query = query.eq("team_leader_id", user.id);
      return query;
    })(),
    (async () => {
      let query = supabase
        .from("activity_logs")
        .select(
          "id, created_at, module, action, reason, previous_value, new_value, actor_role, actor:users!activity_logs_actor_user_id_fkey(full_name)",
          { count: "exact" },
        )
        .order("created_at", { ascending: false })
        .range(from, to);
      if (scopeToOwnTeam) query = query.eq("team_leader_id", user.id);
      if (module) query = query.eq("module", module);
      if (record) query = query.eq("record_id", record);
      return query;
    })(),
  ]);

  const { data: logs, count } = logsQuery;
  const distinctModules = Array.from(new Set((modules ?? []).map((m) => m.module))).sort();
  const totalPages = count ? Math.max(1, Math.ceil(count / PAGE_SIZE)) : 1;

  const pageHref = (p: number) => {
    const params = new URLSearchParams();
    if (module) params.set("module", module);
    if (record) params.set("record", record);
    params.set("page", String(p));
    return `/activity-log?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Activity Log</h1>
          <p className="text-muted-foreground">
            {record ? (
              <>
                History for this record ·{" "}
                <Link href="/activity-log" className="text-primary hover:underline">
                  Clear
                </Link>
              </>
            ) : (
              "Who changed what, and when"
            )}
          </p>
        </div>
        {!record && <ActivityLogFilters modules={distinctModules} />}
      </div>

      <Card>
        <CardContent className="p-0">
          {!logs || logs.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No activity recorded yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Module</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead className="text-right">Diff</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => (
                  <ActivityLogRow
                    key={log.id}
                    timestamp={log.created_at}
                    actorName={log.actor?.full_name ?? "Unknown"}
                    actorRole={log.actor_role}
                    module={log.module}
                    action={log.action}
                    reason={log.reason}
                    previousValue={log.previous_value}
                    newValue={log.new_value}
                  />
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-2">
            {page > 1 ? (
              <Button variant="outline" size="sm" nativeButton={false} render={<Link href={pageHref(page - 1)} />}>
                Previous
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled>
                Previous
              </Button>
            )}
            {page < totalPages ? (
              <Button variant="outline" size="sm" nativeButton={false} render={<Link href={pageHref(page + 1)} />}>
                Next
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled>
                Next
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
