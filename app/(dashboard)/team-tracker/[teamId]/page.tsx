import { redirect, notFound } from "next/navigation";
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
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { currentPeriod, formatPeriod, shiftPeriod } from "@/lib/period";
import { weeksInMonth, currentWeekStart } from "@/lib/week";
import { computeTeamMetrics } from "@/lib/team-metrics";
import { FileLink } from "@/components/shared/file-link";
import { TeamBuildingForm } from "@/app/(dashboard)/team-building/team-building-form";
import {
  AddTeamPdpDialog,
  RemoveTeamPdpButton,
  AddActionStepDialog,
  EditActionStepDialog,
  QuarterNotesDialog,
} from "@/app/(dashboard)/team-pdp/[teamMemberId]/team-pdp-dialogs";
import { MemberWeekCard } from "@/app/(dashboard)/performance/member-week-card";
import { WeekNav } from "@/components/shared/week-nav";
import { AddMeetingDialog } from "@/app/(dashboard)/engagement/add-meeting-dialog";
import { getSynergyTeamOptions } from "@/lib/synergy-teams";
import { DeleteMeetingButton } from "@/app/(dashboard)/engagement/delete-meeting-button";
import { AttendanceStatusOverride } from "./attendance-status-select";
import { MEETING_ATTENDANCE_LABELS, MEETING_ATTENDANCE_BADGE_VARIANT } from "@/lib/validation/engagement";
import { BackLink } from "@/components/shared/back-link";
import type { Tables } from "@/lib/types/database.types";

function pct(value: number | null) {
  return value !== null ? `${value}%` : "—";
}

function attendedBadgeVariant(present: number, total: number): "success" | "warning" | "destructive" | "outline" {
  if (total === 0) return "outline";
  const pct = (present / total) * 100;
  if (pct >= 90) return "success";
  if (pct >= 75) return "warning";
  return "destructive";
}

// Prev/Next month controls, reused on every card whose data is scoped to
// `period` (Team Dashboard, Performance, Engagement) so each can be browsed
// independently instead of only the summary row switching months.
function PeriodNav({ teamId, period }: { teamId: string; period: string }) {
  const isCurrentPeriod = period === currentPeriod();
  return (
    <div className="flex items-center gap-1">
      <Link
        href={`/team-tracker/${teamId}?period=${shiftPeriod(period, -1)}`}
        className="hover:bg-accent inline-flex size-7 items-center justify-center rounded-md"
        aria-label="Previous month"
      >
        <ChevronLeft className="size-4" />
      </Link>
      {!isCurrentPeriod && (
        <Link href={`/team-tracker/${teamId}`} className="text-primary text-xs hover:underline">
          Today
        </Link>
      )}
      <Link
        href={`/team-tracker/${teamId}?period=${shiftPeriod(period, 1)}`}
        className="hover:bg-accent inline-flex size-7 items-center justify-center rounded-md"
        aria-label="Next month"
      >
        <ChevronRight className="size-4" />
      </Link>
    </div>
  );
}

export default async function TeamTrackerDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ teamId: string }>;
  searchParams: Promise<{ period?: string; week?: string }>;
}) {
  const { teamId } = await params;
  const { period: periodParam, week: weekParam } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "senior_manager") redirect("/dashboard");

  const canDelete = user.role === "administrator" || user.role === "pm_manager";

  const supabase = await createClient();
  const { data: team } = await supabase
    .from("teams")
    .select(
      "*, team_leader:users!teams_team_leader_id_fkey(full_name, email), department:departments!teams_department_id_fkey(name)",
    )
    .eq("id", teamId)
    .maybeSingle();

  if (!team) notFound();

  // Defaults to the current month, but every metric below (performance,
  // weekly tasks, engagement) is month-scoped data an SM records live — a
  // viewer opening this right after a month rolls over would otherwise see
  // everything blank until fresh data exists, with no way to look back at
  // last month's. periodParam lets Prev/Next page between months instead.
  const period = /^\d{4}-\d{2}-01$/.test(periodParam ?? "") ? periodParam! : currentPeriod();
  const weeks = weeksInMonth(period);
  // The Performance card shows one week at a time — the current week when
  // viewing this month, otherwise week 1 (same as the SM's Performance page).
  const selectedWeek =
    weekParam && weeks.includes(weekParam)
      ? weekParam
      : weeks.includes(currentWeekStart())
        ? currentWeekStart()
        : weeks[0];

  const [{ data: members }, { data: building }] = await Promise.all([
    supabase.from("team_members").select("*").eq("team_id", teamId).eq("is_active", true).order("full_name"),
    supabase.from("team_building").select("*").eq("team_id", teamId).maybeSingle(),
  ]);

  const metrics = await computeTeamMetrics(supabase, teamId, members ?? [], period);
  const memberIds = (members ?? []).map((m) => m.id);

  // Team PDP detail
  const { data: pdps } =
    memberIds.length > 0
      ? await supabase.from("team_pdps").select("*").in("team_member_id", memberIds).eq("is_active", true).order("created_at")
      : { data: [] as Tables<"team_pdps">[] };
  const pdpIds = (pdps ?? []).map((p) => p.id);
  const { data: quarters } =
    pdpIds.length > 0
      ? await supabase.from("team_pdp_quarters").select("*").in("team_pdp_id", pdpIds).order("quarter")
      : { data: [] as Tables<"team_pdp_quarters">[] };
  const quarterIds = (quarters ?? []).map((q) => q.id);
  const { data: actionSteps } =
    quarterIds.length > 0
      ? await supabase.from("team_pdp_action_steps").select("*").in("team_pdp_quarter_id", quarterIds).order("step_order")
      : { data: [] as Tables<"team_pdp_action_steps">[] };

  const pdpsByMember = new Map<string, Tables<"team_pdps">[]>();
  for (const p of pdps ?? []) {
    const list = pdpsByMember.get(p.team_member_id) ?? [];
    list.push(p);
    pdpsByMember.set(p.team_member_id, list);
  }
  const quartersByPdp = new Map<string, Tables<"team_pdp_quarters">[]>();
  for (const q of quarters ?? []) {
    const list = quartersByPdp.get(q.team_pdp_id) ?? [];
    list.push(q);
    quartersByPdp.set(q.team_pdp_id, list);
  }
  const stepsByQuarter = new Map<string, Tables<"team_pdp_action_steps">[]>();
  for (const s of actionSteps ?? []) {
    const list = stepsByQuarter.get(s.team_pdp_quarter_id) ?? [];
    list.push(s);
    stepsByQuarter.set(s.team_pdp_quarter_id, list);
  }

  // Performance detail
  const [{ data: parameters }, { data: records }, { data: tasks }] = await Promise.all([
    supabase
      .from("performance_parameters")
      .select("*")
      .eq("is_active", true)
      .or(`team_id.eq.${teamId},and(team_id.is.null,department_id.eq.${team.department_id})`)
      .order("parameter_name"),
    memberIds.length > 0
      ? supabase.from("performance_records").select("*").in("team_member_id", memberIds).eq("week_start_date", selectedWeek)
      : Promise.resolve({ data: [] as Tables<"performance_records">[] }),
    memberIds.length > 0
      ? supabase.from("weekly_tasks").select("*").in("team_member_id", memberIds).eq("week_start_date", selectedWeek).order("task_order")
      : Promise.resolve({ data: [] as Tables<"weekly_tasks">[] }),
  ]);

  const { data: weekComments } =
    memberIds.length > 0
      ? await supabase
          .from("performance_week_comments")
          .select("team_member_id, comment, visible_to_member")
          .in("team_member_id", memberIds)
          .eq("week_start_date", selectedWeek)
      : { data: [] as { team_member_id: string; comment: string; visible_to_member: boolean }[] };
  const commentByMember = new Map((weekComments ?? []).map((c) => [c.team_member_id, c]));

  const recordKey = (memberId: string, parameterId: string, week: string) => `${memberId}|${parameterId}|${week}`;
  const recordByKey = new Map((records ?? []).map((r) => [recordKey(r.team_member_id, r.parameter_id, r.week_start_date), r]));
  const tasksByMemberWeek = new Map<string, Tables<"weekly_tasks">[]>();
  for (const t of tasks ?? []) {
    const key = `${t.team_member_id}|${t.week_start_date}`;
    const list = tasksByMemberWeek.get(key) ?? [];
    list.push(t);
    tasksByMemberWeek.set(key, list);
  }

  // Engagement detail — scoped to the same period as everything else above,
  // so switching months actually changes which meetings show instead of
  // always dumping the team's entire history in one unbroken list. Also
  // includes meetings inherited via a current member's attendance history
  // from a team they were moved out of (e.g. their old SM resigned), shown
  // view-only below, so the numbers keep following the member.
  const periodStart = period;
  const periodEnd = shiftPeriod(period, 1);
  // For the Synergy Meet "which team" picker and to label past ones.
  const synergyTeams = await getSynergyTeamOptions();
  const synergyLabelById = new Map(synergyTeams.map((t) => [t.id, t.label]));
  const [{ data: ownMeetings }, { data: inheritedAttendance }] = await Promise.all([
    supabase.from("engagement_meetings").select("*").eq("team_id", teamId),
    memberIds.length > 0
      ? supabase.from("engagement_attendance").select("*, engagement_meetings(*)").in("team_member_id", memberIds)
      : Promise.resolve({
          data: [] as (Tables<"engagement_attendance"> & { engagement_meetings: Tables<"engagement_meetings"> | null })[],
        }),
  ]);
  const meetingById = new Map<string, Tables<"engagement_meetings">>();
  for (const m of ownMeetings ?? []) meetingById.set(m.id, m);
  for (const a of inheritedAttendance ?? []) {
    if (a.engagement_meetings) meetingById.set(a.engagement_meetings.id, a.engagement_meetings);
  }
  const meetings = [...meetingById.values()]
    .filter((m) => m.meeting_date >= periodStart && m.meeting_date < periodEnd)
    .sort((a, b) => b.meeting_date.localeCompare(a.meeting_date));
  const meetingIds = meetings.map((m) => m.id);
  const [{ data: attendance }, { data: screenshots }] = await Promise.all([
    meetingIds.length > 0
      ? supabase.from("engagement_attendance").select("*").in("engagement_meeting_id", meetingIds)
      : Promise.resolve({ data: [] as Tables<"engagement_attendance">[] }),
    meetingIds.length > 0
      ? supabase.from("engagement_meeting_screenshots").select("*").in("engagement_meeting_id", meetingIds).order("file_order")
      : Promise.resolve({ data: [] as Tables<"engagement_meeting_screenshots">[] }),
  ]);
  const attendanceByMeeting = new Map<string, Tables<"engagement_attendance">[]>();
  for (const a of attendance ?? []) {
    const list = attendanceByMeeting.get(a.engagement_meeting_id) ?? [];
    list.push(a);
    attendanceByMeeting.set(a.engagement_meeting_id, list);
  }
  const screenshotsByMeeting = new Map<string, Tables<"engagement_meeting_screenshots">[]>();
  for (const s of screenshots ?? []) {
    const list = screenshotsByMeeting.get(s.engagement_meeting_id) ?? [];
    list.push(s);
    screenshotsByMeeting.set(s.engagement_meeting_id, list);
  }
  // A historical meeting can list attendees who never moved to this team
  // (former teammates who stayed with the old team) — resolve any names
  // missing from the current roster separately.
  const memberIdSet = new Set(memberIds);
  const attendeeIds = new Set((attendance ?? []).map((a) => a.team_member_id));
  const missingIds = [...attendeeIds].filter((id) => !memberIdSet.has(id));
  const { data: otherAttendees } =
    missingIds.length > 0
      ? await supabase.from("team_members").select("id, full_name").in("id", missingIds)
      : { data: [] as { id: string; full_name: string }[] };
  const memberById = new Map([
    ...(members ?? []).map((m): [string, string] => [m.id, m.full_name]),
    ...(otherAttendees ?? []).map((m): [string, string] => [m.id, m.full_name]),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <BackLink href="/team-tracker" label="Back to Team Tracker" />
        <h1 className="text-2xl font-semibold tracking-tight">{team.team_leader?.full_name}</h1>
        <p className="text-muted-foreground">
          {team.department?.name} · {team.team_leader?.email}
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Team Dashboard — {formatPeriod(period)}</CardTitle>
          <PeriodNav teamId={teamId} period={period} />
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Junior Manager</TableHead>
                <TableHead>PDP Completion</TableHead>
                <TableHead>Target vs Achieved</TableHead>
                <TableHead>Efficiency</TableHead>
                <TableHead>Engagement</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {metrics.byMember.map(({ member, pdpPct, performancePct, efficiencyPct, engagementPct }) => (
                <TableRow key={member.id}>
                  <TableCell className="font-medium">{member.full_name}</TableCell>
                  <TableCell>{pct(pdpPct)}</TableCell>
                  <TableCell>{pct(performancePct)}</TableCell>
                  <TableCell>{pct(efficiencyPct)}</TableCell>
                  <TableCell>{pct(engagementPct)}</TableCell>
                </TableRow>
              ))}
              <TableRow className="font-medium">
                <TableCell>Team Average</TableCell>
                <TableCell>{pct(metrics.teamPdpPct)}</TableCell>
                <TableCell>{pct(metrics.teamPerformancePct)}</TableCell>
                <TableCell>{pct(metrics.teamEfficiencyPct)}</TableCell>
                <TableCell>{pct(metrics.teamEngagementPct)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Team Building</CardTitle>
        </CardHeader>
        <CardContent>
          <TeamBuildingForm existing={building ?? null} teamId={teamId} isOverride />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Team PDP</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {(members ?? []).map((member) => {
            const memberPdps = pdpsByMember.get(member.id) ?? [];
            return (
              <div key={member.id} className="space-y-3 rounded-lg border p-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-medium">{member.full_name}</h3>
                  <AddTeamPdpDialog teamMemberId={member.id} disabled={memberPdps.length >= 2} />
                </div>
                {memberPdps.length === 0 ? (
                  <p className="text-muted-foreground text-sm">No PDPs added yet.</p>
                ) : (
                  memberPdps.map((pdp) => {
                    const pdpQuarters = quartersByPdp.get(pdp.id) ?? [];
                    return (
                      <div key={pdp.id} className="space-y-2 rounded-md border p-3">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{pdp.pdp_name}</span>
                          {canDelete && <RemoveTeamPdpButton id={pdp.id} />}
                        </div>
                        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                          {pdpQuarters.map((quarter) => {
                            const steps = stepsByQuarter.get(quarter.id) ?? [];
                            return (
                              <div key={quarter.id} className="space-y-2 rounded-md border p-2 text-sm">
                                <span className="font-medium">Q{quarter.quarter}</span>
                                {steps.length === 0 ? (
                                  <p className="text-muted-foreground text-xs">No action steps yet.</p>
                                ) : (
                                  steps.map((step) => (
                                    <div key={step.id} className="rounded border p-2">
                                      <p className={step.is_completed ? "line-through opacity-70" : undefined}>
                                        {step.step_text}
                                      </p>
                                      {step.kpi && (
                                        <p className="text-muted-foreground text-xs">
                                          <span className="font-medium">KPI:</span> {step.kpi}
                                        </p>
                                      )}
                                      <div className="mt-1 flex justify-end">
                                        <EditActionStepDialog step={step} isOverride />
                                      </div>
                                    </div>
                                  ))
                                )}
                                <div className="flex items-center justify-between pt-1">
                                  <AddActionStepDialog teamPdpQuarterId={quarter.id} />
                                  <QuarterNotesDialog
                                    teamPdpQuarterId={quarter.id}
                                    existingNotes={quarter.progress_notes}
                                    isOverride
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Performance — {formatPeriod(period)}</CardTitle>
          <PeriodNav teamId={teamId} period={period} />
        </CardHeader>
        <CardContent className="space-y-4">
          {!parameters || parameters.length === 0 ? (
            <p className="text-muted-foreground text-sm">No performance parameters configured.</p>
          ) : (members ?? []).length === 0 ? (
            <p className="text-muted-foreground text-sm">No Junior Managers on this team.</p>
          ) : (
            <>
              <WeekNav basePath={`/team-tracker/${teamId}`} period={period} weeks={weeks} selected={selectedWeek} />

              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted-foreground">Jump to:</span>
                {(members ?? []).map((m) => (
                  <a key={m.id} href={`#perf-jm-${m.id}`} className="hover:bg-accent rounded-md border px-2 py-1">
                    {m.full_name}
                  </a>
                ))}
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                {(members ?? []).map((member) => (
                  <MemberWeekCard
                    key={member.id}
                    anchorId={`perf-jm-${member.id}`}
                    member={member}
                    week={selectedWeek}
                    tasks={tasksByMemberWeek.get(`${member.id}|${selectedWeek}`) ?? []}
                    comment={commentByMember.get(member.id)?.comment ?? null}
                commentVisibleToMember={commentByMember.get(member.id)?.visible_to_member ?? false}
                    parameters={parameters}
                    recordsByParameter={
                      new Map(
                        parameters.flatMap((p) => {
                          const r = recordByKey.get(recordKey(member.id, p.id, selectedWeek));
                          return r ? [[p.id, r] as const] : [];
                        }),
                      )
                    }
                    isOverride
                    canRemoveTasks={canDelete}
                  />
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Engagement — {formatPeriod(period)}</CardTitle>
          <div className="flex items-center gap-2">
            <PeriodNav teamId={teamId} period={period} />
            <AddMeetingDialog
              teamId={teamId}
              members={(members ?? []).map((m) => ({ id: m.id, full_name: m.full_name }))}
              synergyTeams={synergyTeams}
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {!meetings || meetings.length === 0 ? (
            <p className="text-muted-foreground text-sm">No engagement records for {formatPeriod(period)}.</p>
          ) : (
            meetings.map((meeting) => {
              const meetingAttendance = attendanceByMeeting.get(meeting.id) ?? [];
              const meetingScreenshots = screenshotsByMeeting.get(meeting.id) ?? [];
              const present = meetingAttendance.filter((a) => a.status === "present");
              // Inherited from a member's previous team — shown for the
              // history/numbers only, not editable from here.
              const isHistorical = meeting.team_id !== teamId;
              return (
                <div key={meeting.id} className="space-y-2 rounded-lg border p-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">
                      {meeting.engagement_type || "Engagement"} — {meeting.meeting_date}
                    </span>
                    <div className="flex items-center gap-2">
                      {isHistorical && <Badge variant="outline">From a previous team</Badge>}
                      <Badge variant={attendedBadgeVariant(present.length, meetingAttendance.length)}>
                        {present.length}/{meetingAttendance.length} present
                      </Badge>
                      {!isHistorical && (
                        <>
                          <AddMeetingDialog
                            teamId={teamId}
                            members={(members ?? []).map((m) => ({ id: m.id, full_name: m.full_name }))}
                            synergyTeams={synergyTeams}
                            meeting={meeting}
                            existingScreenshots={meetingScreenshots}
                            existingAttendance={meetingAttendance}
                            requireOverrideReason
                            trigger={
                              <Button variant="ghost" size="sm">
                                Edit
                              </Button>
                            }
                          />
                          <DeleteMeetingButton meetingId={meeting.id} requireOverrideReason />
                        </>
                      )}
                    </div>
                  </div>
                  {(meeting.synergy_team_id || meeting.synergy_user_id) && (
                    <p>
                      <span className="font-medium">Synergy meet with: </span>
                      {synergyLabelById.get(meeting.synergy_team_id ?? meeting.synergy_user_id ?? "") ??
                        (meeting.synergy_team_id ? "A team that's no longer active" : "A PM Manager who's no longer active")}
                    </p>
                  )}
                  {meeting.agenda && (
                    <p>
                      <span className="font-medium">Agenda: </span>
                      {meeting.agenda}
                    </p>
                  )}
                  {meeting.qualitative_feedback && (
                    <p>
                      <span className="font-medium">Feedback: </span>
                      {meeting.qualitative_feedback}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-3">
                    {meeting.agenda_image_url && <FileLink path={meeting.agenda_image_url} label="Agenda picture" />}
                    {meeting.presentation_url && <FileLink path={meeting.presentation_url} label="Presentation" />}
                    {meeting.mom_url && <FileLink path={meeting.mom_url} label="Minutes of Meeting" />}
                    {meetingScreenshots.map((s, i) => (
                      <FileLink key={s.id} path={s.file_url} label={`Screenshot ${i + 1}`} />
                    ))}
                  </div>
                  <div className="space-y-1">
                    <span className="font-medium">Attendance:</span>
                    {meetingAttendance.map((a) => (
                      <div key={a.id} className="flex items-center justify-between gap-2 pl-2">
                        <span>{memberById.get(a.team_member_id) ?? "?"}</span>
                        {isHistorical ? (
                          <Badge variant={MEETING_ATTENDANCE_BADGE_VARIANT[a.status]}>
                            {MEETING_ATTENDANCE_LABELS[a.status]}
                          </Badge>
                        ) : (
                          <AttendanceStatusOverride attendanceId={a.id} currentStatus={a.status} />
                        )}
                      </div>
                    ))}
                    {meetingAttendance.length === 0 && (
                      <p className="text-muted-foreground text-xs">No attendance recorded.</p>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
