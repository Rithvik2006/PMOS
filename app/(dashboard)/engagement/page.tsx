import { redirect } from "next/navigation";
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
import { FileLink } from "@/components/shared/file-link";
import { PeriodNav } from "@/components/shared/period-nav";
import { parsePeriod, formatPeriod, shiftPeriod } from "@/lib/period";
import { AddMeetingDialog } from "./add-meeting-dialog";
import { getSynergyTeamOptions } from "@/lib/synergy-teams";
import { DeleteMeetingButton } from "./delete-meeting-button";
import { MEETING_ATTENDANCE_LABELS, MEETING_ATTENDANCE_BADGE_VARIANT } from "@/lib/validation/engagement";

function attendedBadgeVariant(present: number, total: number): "success" | "warning" | "destructive" | "outline" {
  if (total === 0) return "outline";
  const pct = (present / total) * 100;
  if (pct >= 90) return "success";
  if (pct >= 75) return "warning";
  return "destructive";
}
import type { Tables } from "@/lib/types/database.types";

export default async function EngagementPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "senior_manager") redirect("/team-tracker");

  const period = parsePeriod((await searchParams).period);
  const periodEnd = shiftPeriod(period, 1);

  const supabase = await createClient();
  const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", user.id).single();

  const { data: members } = team
    ? await supabase
        .from("team_members")
        .select("id, full_name")
        .eq("team_id", team.id)
        .eq("is_active", true)
        .order("full_name")
    : { data: [] };

  const memberIds = (members ?? []).map((m) => m.id);
  // For the Synergy Meet "which team" picker and to label past ones.
  const synergyTeams = await getSynergyTeamOptions();
  const synergyLabelById = new Map(synergyTeams.map((t) => [t.id, t.label]));

  // Meetings this team logged directly, plus any a current member's
  // attendance history still points at from a team they were moved out of
  // (e.g. their old Senior Manager resigned) — those stay visible here,
  // view-only, instead of disappearing just because the meeting row's
  // team_id belongs to a different team now.
  const [{ data: ownMeetings }, { data: inheritedAttendance }] = await Promise.all([
    team
      ? supabase.from("engagement_meetings").select("*").eq("team_id", team.id)
      : Promise.resolve({ data: [] as Tables<"engagement_meetings">[] }),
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
  // Only the month being viewed — every number below (counts, consolidated
  // attendance, the summary table) follows it.
  const meetings = [...meetingById.values()]
    .filter((m) => m.meeting_date >= period && m.meeting_date < periodEnd)
    .sort((a, b) => b.meeting_date.localeCompare(a.meeting_date));

  const meetingIds = meetings.map((m) => m.id);
  const [{ data: attendance }, { data: screenshots }] = await Promise.all([
    meetingIds.length > 0
      ? supabase.from("engagement_attendance").select("*").in("engagement_meeting_id", meetingIds)
      : Promise.resolve({ data: [] as Tables<"engagement_attendance">[] }),
    meetingIds.length > 0
      ? supabase
          .from("engagement_meeting_screenshots")
          .select("*")
          .in("engagement_meeting_id", meetingIds)
          .order("file_order")
      : Promise.resolve({ data: [] as Tables<"engagement_meeting_screenshots">[] }),
  ]);

  const totalMeetings = meetings?.length ?? 0;
  // Inherited meetings can carry attendance rows for people who never moved
  // to this team (former teammates who stayed put) — excluded here so the
  // consolidated rate reflects only this roster, matching the summary table.
  const memberIdSet = new Set(memberIds);
  const rosterAttendance = (attendance ?? []).filter((a) => memberIdSet.has(a.team_member_id));
  const totalAttendanceRows = rosterAttendance.length;
  // Late still counts toward the engagement rate — it's tracked separately
  // in the attendance summary below, but a late arrival is still attendance.
  const presentRows = rosterAttendance.filter((a) => a.status === "present" || a.status === "late").length;
  const consolidatedPct =
    totalAttendanceRows > 0 ? Math.round((presentRows / totalAttendanceRows) * 100) : null;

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
  // (former teammates who stayed with the old team) — their names aren't in
  // the current roster fetch, so resolve any missing ones separately.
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

  const attendanceCountsByMember = new Map(
    (members ?? []).map((m) => [
      m.id,
      { present: 0, late: 0, excused_absence: 0, unexcused_absence: 0 },
    ]),
  );
  for (const a of attendance ?? []) {
    const counts = attendanceCountsByMember.get(a.team_member_id);
    if (counts) counts[a.status] += 1;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Team Engagement</h1>
          <p className="text-muted-foreground">
            {formatPeriod(period)} · {totalMeetings} meeting{totalMeetings === 1 ? "" : "s"} recorded
            {consolidatedPct !== null && ` · ${consolidatedPct}% consolidated attendance`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodNav basePath="/engagement" period={period} />
          {team && <AddMeetingDialog teamId={team.id} members={members ?? []} synergyTeams={synergyTeams} />}
        </div>
      </div>

      {members && members.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Attendance Summary</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Junior Manager</TableHead>
                  <TableHead>Present</TableHead>
                  <TableHead>Late</TableHead>
                  <TableHead>Excused Absence</TableHead>
                  <TableHead>Unexcused Absence</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((m) => {
                  const counts = attendanceCountsByMember.get(m.id)!;
                  return (
                    <TableRow key={m.id}>
                      <TableCell className="font-medium">{m.full_name}</TableCell>
                      <TableCell>{counts.present}</TableCell>
                      <TableCell>{counts.late}</TableCell>
                      <TableCell>{counts.excused_absence}</TableCell>
                      <TableCell>{counts.unexcused_absence}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {!meetings || meetings.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            No engagement records for {formatPeriod(period)}.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {meetings.map((meeting) => {
            const meetingAttendance = attendanceByMeeting.get(meeting.id) ?? [];
            const meetingScreenshots = screenshotsByMeeting.get(meeting.id) ?? [];
            const present = meetingAttendance.filter((a) => a.status === "present" || a.status === "late");
            // Inherited from a member's previous team — this SM never ran it,
            // so it's shown for the history/numbers only, not editable here.
            const isHistorical = team ? meeting.team_id !== team.id : false;
            return (
              <Card key={meeting.id}>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between gap-2">
                    <span>
                      {meeting.engagement_type || "Engagement"} — {meeting.meeting_date}
                    </span>
                    <div className="flex items-center gap-2">
                      {isHistorical && <Badge variant="outline">From a previous team</Badge>}
                      <Badge variant={attendedBadgeVariant(present.length, meetingAttendance.length)}>
                        {present.length}/{meetingAttendance.length} attended
                      </Badge>
                      {team && !isHistorical && (
                        <AddMeetingDialog
                          teamId={team.id}
                          members={members ?? []}
                          synergyTeams={synergyTeams}
                          meeting={meeting}
                          existingScreenshots={meetingScreenshots}
                          existingAttendance={meetingAttendance}
                          trigger={
                            <Button variant="ghost" size="sm">
                              Edit
                            </Button>
                          }
                        />
                      )}
                      {!isHistorical && <DeleteMeetingButton meetingId={meeting.id} />}
                    </div>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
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
                    {meeting.agenda_image_url && (
                      <FileLink path={meeting.agenda_image_url} label="Agenda picture" />
                    )}
                    {meeting.presentation_url && (
                      <FileLink path={meeting.presentation_url} label="Presentation" />
                    )}
                    {meeting.mom_url && <FileLink path={meeting.mom_url} label="Minutes of Meeting" />}
                    {meetingScreenshots.map((s, i) => (
                      <FileLink key={s.id} path={s.file_url} label={`Screenshot ${i + 1}`} />
                    ))}
                  </div>
                  <div>
                    <span className="font-medium">Attendance: </span>
                    {meetingAttendance.length === 0 ? (
                      "—"
                    ) : (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {meetingAttendance.map((a) => (
                          <Badge key={a.id} variant={MEETING_ATTENDANCE_BADGE_VARIANT[a.status]}>
                            {memberById.get(a.team_member_id) ?? "?"} · {MEETING_ATTENDANCE_LABELS[a.status]}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
