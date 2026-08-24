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
import { AddMeetingDialog } from "./add-meeting-dialog";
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

export default async function EngagementPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "senior_manager") redirect("/team-tracker");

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

  const { data: meetings } = team
    ? await supabase
        .from("engagement_meetings")
        .select("*")
        .eq("team_id", team.id)
        .order("meeting_date", { ascending: false })
    : { data: [] as Tables<"engagement_meetings">[] };

  const meetingIds = (meetings ?? []).map((m) => m.id);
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
  const totalAttendanceRows = attendance?.length ?? 0;
  // Late still counts toward the engagement rate — it's tracked separately
  // in the attendance summary below, but a late arrival is still attendance.
  const presentRows = (attendance ?? []).filter((a) => a.status === "present" || a.status === "late").length;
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
  const memberById = new Map((members ?? []).map((m) => [m.id, m.full_name]));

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
            {totalMeetings} meeting{totalMeetings === 1 ? "" : "s"} recorded
            {consolidatedPct !== null && ` · ${consolidatedPct}% consolidated attendance`}
          </p>
        </div>
        {team && <AddMeetingDialog teamId={team.id} members={members ?? []} />}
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
            No engagement records this month.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {meetings.map((meeting) => {
            const meetingAttendance = attendanceByMeeting.get(meeting.id) ?? [];
            const meetingScreenshots = screenshotsByMeeting.get(meeting.id) ?? [];
            const present = meetingAttendance.filter((a) => a.status === "present" || a.status === "late");
            return (
              <Card key={meeting.id}>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between gap-2">
                    <span>
                      {meeting.engagement_type || "Engagement"} — {meeting.meeting_date}
                    </span>
                    <div className="flex items-center gap-2">
                      <Badge variant={attendedBadgeVariant(present.length, meetingAttendance.length)}>
                        {present.length}/{meetingAttendance.length} attended
                      </Badge>
                      {team && (
                        <AddMeetingDialog
                          teamId={team.id}
                          members={members ?? []}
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
                      <DeleteMeetingButton meetingId={meeting.id} />
                    </div>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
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
