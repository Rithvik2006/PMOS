import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatPeriod } from "@/lib/period";
import { AUDIT_QUESTION_TYPE_LABELS } from "@/lib/validation/audit";
import { AuditRequirementsChecklist } from "./audit-requirements-checklist";
import { AuditQuestionDialog, RemoveAuditQuestionButton } from "./audit-question-dialogs";
import { AuditCycleStatusButtons } from "./audit-cycle-status-buttons";
import { DeleteAuditCycleDialog } from "./delete-audit-cycle-dialog";
import { EditAuditCycleDialog } from "../audit-cycle-dialogs";
import { AuditSubmissionView } from "./audit-submission-view";
import { AuditResources } from "./audit-resources";
import { BulkReleaseButtons } from "./bulk-release-buttons";
import { FailNoSubmissionDialog } from "./fail-no-submission-dialog";
import { ExemptionDialog } from "./exemption-dialog";
import { ExtendDeadlineDialog } from "./extend-deadline-dialog";
import { getModuleCompletionMap, getMissingEngagementTypes, getGbWithoutPdpSlot } from "@/lib/audit-completion";
import { resultBadgeVariant } from "@/lib/status-colors";
import { StatusPieChart } from "@/components/shared/status-pie-chart";
import { formatIST } from "@/lib/date";
import {
  hasCycleExemption,
  isCycleExemption,
  requiredEngagementTypesFor,
  type AuditModuleKey,
} from "@/lib/audit-modules";
import { BackLink } from "@/components/shared/back-link";
import type { Json, Tables } from "@/lib/types/database.types";

const STATUS_VARIANT: Record<string, "success" | "outline" | "secondary"> = {
  draft: "outline",
  active: "success",
  closed: "secondary",
};

// Initial Status column on the Submissions table: once an org manager has
// reviewed and set initial_result, that (Pass/Fail) always wins — these two
// maps are only the fallback for a submission still awaiting that first
// review, folding the raw submission status into the same "Initial Status"
// column the request asked for (Submitted / Under review, alongside Pass/Fail).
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

const compliancePercent = new Intl.NumberFormat("en-IN", {
  style: "percent",
  maximumFractionDigits: 1,
});

export default async function AuditCycleConfigurePage({
  params,
}: {
  params: Promise<{ cycleId: string }>;
}) {
  const { cycleId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const canManage =
    user.role === "administrator" ||
    user.role === "pm_manager" ||
    user.role === "lcp" ||
    user.role === "vice_president";

  const supabase = await createClient();
  const [
    { data: cycle },
    { data: requirements },
    { data: questions },
    { data: resources },
    { data: exemptions },
    { data: extensions },
  ] = await Promise.all([
    supabase.from("audit_cycles").select("*").eq("id", cycleId).maybeSingle(),
    supabase.from("audit_requirements").select("*").eq("audit_cycle_id", cycleId),
    supabase
      .from("audit_questions")
      .select("*")
      .eq("audit_cycle_id", cycleId)
      .order("question_order"),
    supabase.from("audit_cycle_resources").select("*").eq("audit_cycle_id", cycleId).order("created_at"),
    supabase.from("audit_exemptions").select("*").eq("audit_cycle_id", cycleId),
    supabase.from("audit_deadline_extensions").select("*").eq("audit_cycle_id", cycleId),
  ]);

  if (!cycle) notFound();

  // Senior Managers only see a cycle once it's been activated — a draft
  // cycle is still being configured, not just "not open for submissions yet".
  if (user.role === "senior_manager" && cycle.status === "draft") {
    return (
      <div className="space-y-6">
        <div>
          <BackLink href="/audits" label="Back to Audits" />
          <h1 className="text-2xl font-semibold tracking-tight">{cycle.name}</h1>
        </div>
        <Card>
          <CardContent className="p-6">
            <p className="text-sm text-muted-foreground">
              This audit cycle hasn&apos;t been activated yet — check back once it&apos;s open.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const exemptionsByTeamLeader = new Map<string, Tables<"audit_exemptions">[]>();
  for (const e of exemptions ?? []) {
    exemptionsByTeamLeader.set(e.team_leader_id, [...(exemptionsByTeamLeader.get(e.team_leader_id) ?? []), e]);
  }
  const extensionByTeamLeader = new Map<string, Tables<"audit_deadline_extensions">>();
  for (const ext of extensions ?? []) {
    extensionByTeamLeader.set(ext.team_leader_id, ext);
  }
  const cycleSubmissionDeadline = cycle.submission_deadline;
  const effectiveDeadlineFor = (teamLeaderId: string): string =>
    extensionByTeamLeader.get(teamLeaderId)?.extended_deadline ?? cycleSubmissionDeadline;
  const moduleKeys = (requirements ?? []).map((r) => r.module_key as AuditModuleKey);
  const cycleEngagementTypes =
    (requirements ?? []).find((r) => r.module_key === "engagement")?.required_engagement_types ?? [];

  const nextOrder = (questions ?? []).reduce((max, q) => Math.max(max, q.question_order), 0) + 1;
  const sectionSuggestions = [
    ...new Set((questions ?? []).map((q) => q.section_title).filter((s): s is string => !!s)),
  ];
  const questionsBySection = new Map<string, Tables<"audit_questions">[]>();
  for (const q of questions ?? []) {
    const key = q.section_title ?? "";
    questionsBySection.set(key, [...(questionsBySection.get(key) ?? []), q]);
  }

  let submissionSection = null;
  if (user.role === "senior_manager") {
    const myExemptions = exemptionsByTeamLeader.get(user.id) ?? [];
    const isCycleRelaxed = hasCycleExemption(myExemptions);
    const relaxedReason = myExemptions.find(isCycleExemption)?.reason || "No reason given";
    // Types relaxed for this Senior Manager don't have to be logged.
    const requiredEngagementTypes = requiredEngagementTypesFor(cycleEngagementTypes, myExemptions);
    const [completion, missingEngagementTypes, gbWithoutPdpSlot, { data: submission }] = await Promise.all([
      getModuleCompletionMap(supabase, moduleKeys, user.id, cycle.period, requiredEngagementTypes, effectiveDeadlineFor(user.id)),
      getMissingEngagementTypes(supabase, user.id, cycle.period, requiredEngagementTypes, effectiveDeadlineFor(user.id)),
      moduleKeys.includes("pdp_tribes") ? getGbWithoutPdpSlot(supabase, user.id) : Promise.resolve([] as string[]),
      supabase
        .from("audit_submissions")
        .select("*, current_version:audit_submission_versions!fk_audit_submissions_current_version(answers)")
        .eq("audit_cycle_id", cycleId)
        .eq("team_leader_id", user.id)
        .maybeSingle(),
    ]);

    const initialAnswers = (submission?.current_version?.answers as Record<string, Json> | null) ?? {};

    const { data: result } = submission
      ? await supabase
          .from("audit_results")
          .select(
            "final_result, final_remarks, is_released, initial_result, initial_remarks, initial_released_at, correction_window_start, correction_window_end",
          )
          .eq("audit_submission_id", submission.id)
          .maybeSingle()
      : { data: null };

    const releasedResult = result?.is_released
      ? { final_result: result.final_result, final_remarks: result.final_remarks }
      : null;
    const initialReleasedResult =
      result?.initial_released_at && !result.is_released
        ? {
            initial_result: result.initial_result,
            initial_remarks: result.initial_remarks,
            correction_window_start: result.correction_window_start,
            correction_window_end: result.correction_window_end,
          }
        : null;

    submissionSection = (
      <AuditSubmissionView
        cycleId={cycle.id}
        userId={user.id}
        cycleActive={cycle.status === "active"}
        cycleStartDate={cycle.start_date}
        submissionDeadline={effectiveDeadlineFor(user.id)}
        moduleKeys={moduleKeys}
        requirements={requirements ?? []}
        completion={completion}
        missingEngagementTypes={missingEngagementTypes}
        gbWithoutPdpSlot={gbWithoutPdpSlot}
        questions={questions ?? []}
        resources={resources ?? []}
        exemptions={myExemptions}
        isCycleRelaxed={isCycleRelaxed}
        relaxedReason={relaxedReason}
        submissionStatus={submission?.status ?? "not_submitted"}
        initialAnswers={initialAnswers as Record<string, unknown>}
        releasedResult={releasedResult}
        initialReleasedResult={initialReleasedResult}
      />
    );
  }

  const canReview =
    user.role === "administrator" ||
    user.role === "pm_manager" ||
    user.role === "vice_president" ||
    user.role === "lcp";

  let submissionsTable = null;
  let resultsChart = null;
  let departmentCompliance = null;
  if (user.role !== "senior_manager") {
    const [{ data: allTeams }, { data: allSubmissions }] = await Promise.all([
      supabase
        .from("teams")
        .select(
          "id, department_id, team_leader_id, team_leader:users!teams_team_leader_id_fkey(full_name, is_active), department:departments!teams_department_id_fkey(name)",
        )
        .order("team_leader_id"),
      supabase
        .from("audit_submissions")
        .select(
          "id, team_leader_id, status, audit_results(initial_result, initial_remarks, final_result, final_remarks, initial_released_at, is_released)",
        )
        .eq("audit_cycle_id", cycleId),
    ]);

    // Team Leaders who have resigned or been terminated (is_active = false)
    // are left out of the table and of every count below.
    const teams = (allTeams ?? []).filter((t) => t.team_leader?.is_active !== false);
    const activeLeaderIds = new Set(teams.map((t) => t.team_leader_id));
    const submissions = (allSubmissions ?? []).filter((s) => activeLeaderIds.has(s.team_leader_id));

    const submissionByLeader = new Map((submissions ?? []).map((s) => [s.team_leader_id, s]));
    const complianceByDepartment = new Map<
      string,
      { name: string; leaders: Set<string>; initialPasses: number; finalPasses: number }
    >();
    for (const team of teams) {
      const leaderId = team.team_leader_id;
      if (hasCycleExemption(exemptionsByTeamLeader.get(leaderId) ?? [])) continue;

      let department = complianceByDepartment.get(team.department_id);
      if (!department) {
        department = {
          name: team.department?.name ?? "Unknown department",
          leaders: new Set(),
          initialPasses: 0,
          finalPasses: 0,
        };
        complianceByDepartment.set(team.department_id, department);
      }
      if (department.leaders.has(leaderId)) continue;
      department.leaders.add(leaderId);

      const result = submissionByLeader.get(leaderId)?.audit_results;
      if (result?.initial_result === "pass") department.initialPasses += 1;
      if (result?.final_result === "pass") department.finalPasses += 1;
    }

    departmentCompliance = (
      <Card>
        <CardHeader>
          <CardTitle>Department compliance</CardTitle>
          <p className="text-sm text-muted-foreground">
            Passes divided by eligible Team Leaders in each department. Pending and missing
            submissions count toward the total. Cycle-exempt and inactive Team Leaders are excluded.
          </p>
        </CardHeader>
        <CardContent>
          {complianceByDepartment.size === 0 ? (
            <p className="text-sm text-muted-foreground">No eligible Team Leaders in this cycle.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Department</TableHead>
                  <TableHead className="text-right">Initial compliance</TableHead>
                  <TableHead className="text-right">Final compliance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...complianceByDepartment].sort(([, a], [, b]) => a.name.localeCompare(b.name)).map(
                  ([id, { name, leaders, initialPasses, finalPasses }]) => (
                    <TableRow key={id}>
                      <TableCell className="font-medium">{name}</TableCell>
                      {([["initial", initialPasses], ["final", finalPasses]] as const).map(([stage, passes]) => (
                        <TableCell key={stage} className="text-right tabular-nums">
                          <span className="font-medium">{compliancePercent.format(passes / leaders.size)}</span>
                          <span className="ml-2 text-muted-foreground">({passes}/{leaders.size})</span>
                        </TableCell>
                      ))}
                    </TableRow>
                  ),
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    );

    // Cycle-relaxed team leaders never get a pass/fail — exclude them from
    // every count below (bulk-release eligibility, the pass/fail/pending
    // chart) the same way they're excluded from the table's status columns.
    const nonExemptSubmissions = (submissions ?? []).filter(
      (s) => !hasCycleExemption(exemptionsByTeamLeader.get(s.team_leader_id) ?? []),
    );
    const eligibleInitialCount = nonExemptSubmissions.filter(
      (s) => s.audit_results?.initial_result && !s.audit_results.initial_released_at,
    ).length;
    const eligibleFinalCount = nonExemptSubmissions.filter(
      (s) => s.audit_results?.final_result && !s.audit_results.is_released,
    ).length;
    // Currently in the correction phase — initial released, not yet
    // finalized-and-released — so their correction window can be edited.
    const eligibleWindowEditCount = nonExemptSubmissions.filter(
      (s) => s.audit_results?.initial_released_at && !s.audit_results.is_released,
    ).length;

    let cyclePass = 0;
    let cycleFail = 0;
    let cyclePending = 0;
    for (const s of nonExemptSubmissions) {
      const result = s.audit_results?.final_result ?? s.audit_results?.initial_result;
      if (result === "pass") cyclePass += 1;
      else if (result === "fail") cycleFail += 1;
      else cyclePending += 1;
    }

    resultsChart = (
      <Card>
        <CardHeader>
          <CardTitle>Results</CardTitle>
        </CardHeader>
        <CardContent>
          <StatusPieChart
            data={[
              { name: "Pass", value: cyclePass, color: "var(--success)" },
              { name: "Fail", value: cycleFail, color: "var(--destructive)" },
              { name: "Pending", value: cyclePending, color: "var(--warning)" },
            ]}
          />
        </CardContent>
      </Card>
    );

    submissionsTable = (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Submissions</CardTitle>
          {canReview && (
            <BulkReleaseButtons
              cycleId={cycleId}
              eligibleInitialCount={eligibleInitialCount}
              eligibleFinalCount={eligibleFinalCount}
              eligibleWindowEditCount={eligibleWindowEditCount}
            />
          )}
        </CardHeader>
        <CardContent className="p-0">
          {!teams || teams.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No teams found.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Team Leader</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Initial Status</TableHead>
                  <TableHead>Initial Reason</TableHead>
                  <TableHead>Final Status</TableHead>
                  <TableHead>Final Reason</TableHead>
                  {canReview && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {teams.map((team) => {
                  const submission = submissionByLeader.get(team.team_leader_id);
                  const result = submission?.audit_results;
                  const teamDeadlinePassed = Date.now() > new Date(effectiveDeadlineFor(team.team_leader_id)).getTime();
                  const submissionStatus = submission?.status ?? "not_submitted";
                  const teamExemptions = exemptionsByTeamLeader.get(team.team_leader_id) ?? [];
                  const isRelaxed = hasCycleExemption(teamExemptions);
                  const relaxedReason = teamExemptions.find(isCycleExemption)?.reason || "No reason given";
                  return (
                    <TableRow key={team.id}>
                      <TableCell className="font-medium">{team.team_leader?.full_name}</TableCell>
                      <TableCell>{team.department?.name}</TableCell>
                      {isRelaxed ? (
                        <>
                          <TableCell>
                            <Badge variant="secondary">Relaxed</Badge>
                          </TableCell>
                          <TableCell className="max-w-[220px] whitespace-normal break-words text-sm text-muted-foreground">{relaxedReason}</TableCell>
                          <TableCell>
                            <Badge variant="secondary">Relaxed</Badge>
                          </TableCell>
                          <TableCell className="max-w-[220px] whitespace-normal break-words text-sm text-muted-foreground">{relaxedReason}</TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell>
                            {result?.initial_result ? (
                              <Badge variant={resultBadgeVariant(result.initial_result)}>{result.initial_result}</Badge>
                            ) : (
                              <Badge variant={INITIAL_STATUS_VARIANT[submissionStatus]}>
                                {INITIAL_STATUS_LABEL[submissionStatus]}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="max-w-[220px] whitespace-normal break-words text-sm text-muted-foreground">
                            {result?.initial_remarks || "—"}
                          </TableCell>
                          <TableCell>
                            {result?.final_result ? (
                              <Badge variant={resultBadgeVariant(result.final_result)}>{result.final_result}</Badge>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="max-w-[220px] whitespace-normal break-words text-sm text-muted-foreground">
                            {result?.final_remarks || "—"}
                          </TableCell>
                        </>
                      )}
                      {canReview && (
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            {!isRelaxed &&
                              (submission ? (
                                <Link
                                  href={`/audits/${cycleId}/submissions/${submission.id}`}
                                  className="text-primary hover:underline"
                                >
                                  Review
                                </Link>
                              ) : (
                                teamDeadlinePassed && (
                                  <FailNoSubmissionDialog
                                    cycleId={cycleId}
                                    teamLeaderId={team.team_leader_id}
                                    teamLeaderName={team.team_leader?.full_name ?? "this Team Leader"}
                                  />
                                )
                              ))}
                            {!isRelaxed && !submission && (
                              <ExtendDeadlineDialog
                                cycleId={cycleId}
                                teamLeaderId={team.team_leader_id}
                                teamLeaderName={team.team_leader?.full_name ?? "this Team Leader"}
                                cycleDeadline={cycle.submission_deadline}
                                existingExtension={extensionByTeamLeader.get(team.team_leader_id) ?? null}
                              />
                            )}
                            <ExemptionDialog
                              cycleId={cycleId}
                              teamLeaderId={team.team_leader_id}
                              teamLeaderName={team.team_leader?.full_name ?? "this Team Leader"}
                              moduleKeys={moduleKeys}
                              requiredEngagementTypes={cycleEngagementTypes}
                              questions={questions ?? []}
                              existingExemptions={teamExemptions}
                            />
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <BackLink href="/audits" label="Back to Audits" />
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{cycle.name}</h1>
            <Badge variant={STATUS_VARIANT[cycle.status]}>{cycle.status}</Badge>
          </div>
          <p className="text-muted-foreground">
            {formatPeriod(cycle.period)} · Submission window {formatIST(cycle.start_date)} –{" "}
            {formatIST(cycle.submission_deadline)}
          </p>
          {cycle.description && <p className="mt-2 max-w-2xl text-sm">{cycle.description}</p>}
        </div>
        {canManage && (
          <div className="flex items-center gap-2">
            <EditAuditCycleDialog cycle={cycle} />
            <AuditCycleStatusButtons cycleId={cycle.id} status={cycle.status} />
            <DeleteAuditCycleDialog cycleId={cycle.id} cycleName={cycle.name} />
          </div>
        )}
      </div>

      {user.role === "senior_manager" ? (
        submissionSection
      ) : (
        <>
          <AuditResources cycleId={cycle.id} resources={resources ?? []} canManage={canManage} />

          <Card>
            <CardHeader>
              <CardTitle>Required modules</CardTitle>
            </CardHeader>
            <CardContent>
              <AuditRequirementsChecklist
                cycleId={cycle.id}
                requirements={requirements ?? []}
                canManage={canManage}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Custom questions</CardTitle>
              {canManage && (
                <AuditQuestionDialog
                  cycleId={cycle.id}
                  nextOrder={nextOrder}
                  sectionSuggestions={sectionSuggestions}
                />
              )}
            </CardHeader>
            <CardContent className="space-y-5">
              {!questions || questions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No custom questions added.</p>
              ) : (
                [...questionsBySection.entries()]
                  .sort(([a], [b]) => (a === "" ? -1 : b === "" ? 1 : 0))
                  .map(([sectionTitle, sectionQuestions]) => (
                    <div key={sectionTitle || "__ungrouped"} className="space-y-3">
                      {sectionTitle && <h3 className="text-sm font-semibold">{sectionTitle}</h3>}
                      {sectionQuestions.map((q) => (
                  <div key={q.id} className="flex items-start justify-between gap-4 rounded-md border p-3">
                    <div>
                      <p className="text-sm font-medium">
                        {q.question_text}
                        {q.is_required && <span className="text-destructive"> *</span>}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {AUDIT_QUESTION_TYPE_LABELS[q.question_type]}
                        {q.options && Array.isArray(q.options) && q.options.length > 0
                          ? ` · ${(q.options as string[]).join(", ")}`
                          : ""}
                      </p>
                    </div>
                    {canManage && (
                      <div className="flex items-center gap-1">
                        <AuditQuestionDialog
                          cycleId={cycle.id}
                          nextOrder={nextOrder}
                          question={q}
                          sectionSuggestions={sectionSuggestions}
                          trigger={
                            <Button variant="ghost" size="sm">
                              Edit
                            </Button>
                          }
                        />
                        <RemoveAuditQuestionButton question={q} cycleId={cycle.id} />
                      </div>
                    )}
                  </div>
                      ))}
                    </div>
                  ))
              )}
            </CardContent>
          </Card>

          {resultsChart}
          {departmentCompliance}
          {submissionsTable}
        </>
      )}
    </div>
  );
}
