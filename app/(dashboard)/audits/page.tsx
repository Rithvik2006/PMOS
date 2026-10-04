import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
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
import { formatIST } from "@/lib/date";
import { resultBadgeVariant } from "@/lib/status-colors";
import { isCycleExemption } from "@/lib/audit-modules";
import { CreateAuditCycleDialog } from "./audit-cycle-dialogs";

const STATUS_VARIANT: Record<string, "success" | "outline" | "secondary"> = {
  draft: "outline",
  active: "success",
  closed: "secondary",
};

// Initial Status fallback for a Senior Manager's own row, before their
// initial result has been reviewed and released to them — mirrors the same
// fallback ladder used on the per-cycle Submissions table for org managers.
const INITIAL_STATUS_LABEL: Record<string, string> = {
  not_submitted: "Not submitted",
  submitted: "Under review",
  correction_required: "Correction required",
  resubmitted: "Under review",
};
const INITIAL_STATUS_VARIANT: Record<string, "outline" | "warning" | "destructive"> = {
  not_submitted: "outline",
  submitted: "warning",
  correction_required: "destructive",
  resubmitted: "warning",
};

export default async function AuditsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const canManage =
    user.role === "administrator" || user.role === "pm_manager" || user.role === "vice_president";

  const supabase = await createClient();
  const cyclesQuery = supabase.from("audit_cycles").select("*").order("period", { ascending: false });
  // Senior Managers only see a cycle once leadership has activated it —
  // "draft" cycles are still being configured and shouldn't be visible.
  const { data: cycles } =
    user.role === "senior_manager" ? await cyclesQuery.neq("status", "draft") : await cyclesQuery;

  const showCounts = user.role !== "senior_manager";
  const showOwnResults = user.role === "senior_manager";
  const ownResultByCycle = new Map<
    string,
    {
      submissionStatus: string;
      initial_result: string | null;
      initial_remarks: string | null;
      initial_released_at: string | null;
      final_result: string | null;
      final_remarks: string | null;
      is_released: boolean;
    }
  >();
  if (showOwnResults && cycles && cycles.length > 0) {
    const { data: ownSubmissions } = await supabase
      .from("audit_submissions")
      .select(
        "audit_cycle_id, status, audit_results(initial_result, initial_remarks, initial_released_at, final_result, final_remarks, is_released)",
      )
      .eq("team_leader_id", user.id)
      .in(
        "audit_cycle_id",
        cycles.map((c) => c.id),
      );

    for (const s of ownSubmissions ?? []) {
      ownResultByCycle.set(s.audit_cycle_id, {
        submissionStatus: s.status,
        initial_result: s.audit_results?.initial_result ?? null,
        initial_remarks: s.audit_results?.initial_remarks ?? null,
        initial_released_at: s.audit_results?.initial_released_at ?? null,
        final_result: s.audit_results?.final_result ?? null,
        final_remarks: s.audit_results?.final_remarks ?? null,
        is_released: s.audit_results?.is_released ?? false,
      });
    }
  }

  // Cycles this SM has been relaxed from entirely — takes priority over
  // ownResultByCycle above, same as the per-cycle Submissions table does.
  const relaxedReasonByCycleId = new Map<string, string>();
  if (showOwnResults && cycles && cycles.length > 0) {
    const { data: ownExemptions } = await supabase
      .from("audit_exemptions")
      .select("audit_cycle_id, reason")
      .eq("team_leader_id", user.id)
      .is("module_key", null)
      .is("question_id", null)
      .in(
        "audit_cycle_id",
        cycles.map((c) => c.id),
      );
    for (const e of ownExemptions ?? []) relaxedReasonByCycleId.set(e.audit_cycle_id, e.reason || "No reason given");
  }

  const counts = new Map<
    string,
    { totalTeams: number; submitted: number; pass: number; fail: number }
  >();
  if (showCounts && cycles) {
    // Team Leaders who have resigned or been terminated (is_active = false)
    // don't count toward any audit total.
    const [{ data: allTeams }, { data: inactiveUsers }] = await Promise.all([
      supabase.from("teams").select("id, team_leader_id"),
      supabase.from("users").select("id").eq("is_active", false),
    ]);
    const inactiveIds = new Set((inactiveUsers ?? []).map((u) => u.id));
    const totalTeams = (allTeams ?? []).filter((t) => !inactiveIds.has(t.team_leader_id)).length;

    await Promise.all(
      cycles.map(async (cycle) => {
        const [{ data: submissions }, { data: cycleExemptions }] = await Promise.all([
          supabase
            .from("audit_submissions")
            .select("id, team_leader_id, audit_results(initial_result, final_result)")
            .eq("audit_cycle_id", cycle.id),
          supabase
            .from("audit_exemptions")
            .select("team_leader_id, module_key, question_id")
            .eq("audit_cycle_id", cycle.id),
        ]);
        // Relaxed team leaders never get a pass/fail — excluded from every
        // count here, including the total team denominator, the same way
        // they're excluded from the per-cycle Submissions table's stats.
        const relaxedLeaderIds = new Set(
          (cycleExemptions ?? [])
            .filter(isCycleExemption)
            .map((e) => e.team_leader_id)
            .filter((id) => !inactiveIds.has(id)),
        );
        const nonExemptSubmissions = (submissions ?? []).filter(
          (s) => !relaxedLeaderIds.has(s.team_leader_id) && !inactiveIds.has(s.team_leader_id),
        );

        let pass = 0;
        let fail = 0;
        for (const s of nonExemptSubmissions) {
          const result = s.audit_results?.final_result ?? s.audit_results?.initial_result;
          if (result === "pass") pass += 1;
          else if (result === "fail") fail += 1;
        }

        counts.set(cycle.id, {
          totalTeams: totalTeams - relaxedLeaderIds.size,
          submitted: nonExemptSubmissions.length,
          pass,
          fail,
        });
      }),
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Audits</h1>
          <p className="text-muted-foreground">Monthly audit cycles across the organization</p>
        </div>
        {canManage && <CreateAuditCycleDialog />}
      </div>

      <Card>
        <CardContent className="p-0">
          {!cycles || cycles.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No audit cycles created yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Submission Deadline</TableHead>
                  <TableHead>Status</TableHead>
                  {showCounts && (
                    <>
                      <TableHead>Submitted</TableHead>
                      <TableHead>Pass</TableHead>
                      <TableHead>Fail</TableHead>
                    </>
                  )}
                  {showOwnResults && (
                    <>
                      <TableHead>Initial Status</TableHead>
                      <TableHead>Initial Reason</TableHead>
                      <TableHead>Final Status</TableHead>
                      <TableHead>Final Reason</TableHead>
                    </>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {cycles.map((cycle) => {
                  const c = counts.get(cycle.id);
                  const own = ownResultByCycle.get(cycle.id);
                  const ownSubmissionStatus = own?.submissionStatus ?? "not_submitted";
                  const ownInitialReleased = !!(own?.initial_result && own.initial_released_at);
                  const ownFinalReleased = !!(own?.final_result && own.is_released);
                  return (
                    <TableRow key={cycle.id}>
                      <TableCell className="font-medium">
                        <Link href={`/audits/${cycle.id}`} prefetch={false} className="hover:underline">
                          {cycle.name}
                        </Link>
                      </TableCell>
                      <TableCell>{formatPeriod(cycle.period)}</TableCell>
                      <TableCell>{formatIST(cycle.submission_deadline)}</TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANT[cycle.status]}>{cycle.status}</Badge>
                      </TableCell>
                      {showCounts && c && (
                        <>
                          <TableCell>
                            {c.submitted}/{c.totalTeams}
                          </TableCell>
                          <TableCell className="text-success font-medium">{c.pass}</TableCell>
                          <TableCell className="text-destructive font-medium">{c.fail}</TableCell>
                        </>
                      )}
                      {showOwnResults &&
                        (relaxedReasonByCycleId.has(cycle.id) ? (
                          <>
                            <TableCell>
                              <Badge variant="secondary">Relaxed</Badge>
                            </TableCell>
                            <TableCell className="max-w-[220px] whitespace-normal break-words text-sm text-muted-foreground">
                              {relaxedReasonByCycleId.get(cycle.id)}
                            </TableCell>
                            <TableCell>
                              <Badge variant="secondary">Relaxed</Badge>
                            </TableCell>
                            <TableCell className="max-w-[220px] whitespace-normal break-words text-sm text-muted-foreground">
                              {relaxedReasonByCycleId.get(cycle.id)}
                            </TableCell>
                          </>
                        ) : (
                          <>
                            <TableCell>
                              {ownInitialReleased ? (
                                <Badge variant={resultBadgeVariant(own!.initial_result)}>{own!.initial_result}</Badge>
                              ) : (
                                <Badge variant={INITIAL_STATUS_VARIANT[ownSubmissionStatus]}>
                                  {INITIAL_STATUS_LABEL[ownSubmissionStatus]}
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="max-w-[220px] whitespace-normal break-words text-sm text-muted-foreground">
                              {(ownInitialReleased && own?.initial_remarks) || "—"}
                            </TableCell>
                            <TableCell>
                              {ownFinalReleased ? (
                                <Badge variant={resultBadgeVariant(own!.final_result)}>{own!.final_result}</Badge>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell className="max-w-[220px] whitespace-normal break-words text-sm text-muted-foreground">
                              {(ownFinalReleased && own?.final_remarks) || "—"}
                            </TableCell>
                          </>
                        ))}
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
