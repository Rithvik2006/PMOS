import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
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
import { FileLink } from "@/components/shared/file-link";
import { AttendanceDialog } from "./attendance-dialog";
import { BulkAttendanceDialog, type AttendanceTeamGroup } from "./bulk-attendance-dialog";
import { AttendanceFilters } from "./attendance-filters";
import { StatusPieChart } from "@/components/shared/status-pie-chart";
import {
  ATTENDANCE_STATUSES,
  ATTENDANCE_STATUS_LABELS,
  ATTENDANCE_STATUS_BADGE_VARIANT,
} from "@/lib/validation/attendance";
import { isOrgManager } from "@/lib/auth/guards";
import type { Tables } from "@/lib/types/database.types";

type UnifiedRecord = {
  eventName: string;
  eventDate: string;
  status: string;
  remarks?: string | null;
  agendaImageUrl?: string | null;
  momUrl?: string | null;
  screenshotUrls?: string[] | null;
};

// Read-only reference materials (agenda picture / MoM / screenshots) that
// Admin/LCP/PM Manager/VP attached when recording the event — shown to the
// Junior/Senior Manager it was recorded for, for their own reference.
function ReferenceFiles({
  agendaImageUrl,
  momUrl,
  screenshotUrls,
}: {
  agendaImageUrl?: string | null;
  momUrl?: string | null;
  screenshotUrls?: string[] | null;
}) {
  const hasAny = agendaImageUrl || momUrl || (screenshotUrls && screenshotUrls.length > 0);
  if (!hasAny) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-2">
      {agendaImageUrl && <FileLink path={agendaImageUrl} label="Agenda" />}
      {momUrl && <FileLink path={momUrl} label="MoM" />}
      {(screenshotUrls ?? []).map((path, i) => (
        <FileLink key={path} path={path} label={`Screenshot ${i + 1}`} />
      ))}
    </div>
  );
}

const ATTENDANCE_STATUS_COLORS: Record<(typeof ATTENDANCE_STATUSES)[number], string> = {
  present: "var(--success)",
  late: "var(--info)",
  excused_absence: "var(--warning)",
  unexcused_absence: "var(--destructive)",
};

function pctBadgeVariant(pct: number): "success" | "warning" | "destructive" {
  if (pct >= 90) return "success";
  if (pct >= 75) return "warning";
  return "destructive";
}

function computePercentage(records: UnifiedRecord[]) {
  if (records.length === 0) return null;
  const counted = records.filter((r) => r.status === "present" || r.status === "late").length;
  return Math.round((counted / records.length) * 100);
}

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; department?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { view: rawView, department: departmentFilter } = await searchParams;
  const view = rawView === "sm" || rawView === "jm" ? rawView : "all";

  if (user.role === "junior_manager") {
    const supabase = await createClient();
    const [{ data: ownRecords }, { data: ownMember }] = await Promise.all([
      user.team_member_id
        ? supabase.from("attendance").select("*").eq("team_member_id", user.team_member_id).order("event_date", { ascending: false })
        : Promise.resolve({ data: [] as Tables<"attendance">[] }),
      user.team_member_id
        ? supabase.from("team_members").select("team_id").eq("id", user.team_member_id).single()
        : Promise.resolve({ data: null }),
    ]);
    const teamId = ownMember?.team_id ?? null;
    const { data: engagementMeetings } = teamId
      ? await supabase.from("engagement_meetings").select("id, meeting_date, engagement_type").eq("team_id", teamId)
      : { data: [] as { id: string; meeting_date: string; engagement_type: string | null }[] };
    const meetingIds = (engagementMeetings ?? []).map((m) => m.id);
    const { data: engagementAttendance } =
      meetingIds.length > 0 && user.team_member_id
        ? await supabase
            .from("engagement_attendance")
            .select("*")
            .in("engagement_meeting_id", meetingIds)
            .eq("team_member_id", user.team_member_id)
        : { data: [] as Tables<"engagement_attendance">[] };
    const meetingById = new Map((engagementMeetings ?? []).map((m) => [m.id, m]));

    const records: UnifiedRecord[] = [
      ...(ownRecords ?? []).map((r) => ({
        eventName: r.event_name,
        eventDate: r.event_date,
        status: r.status,
        remarks: r.remarks,
        agendaImageUrl: r.agenda_image_url,
        momUrl: r.mom_url,
        screenshotUrls: r.screenshot_urls,
      })),
      ...(engagementAttendance ?? []).map((a) => {
        const meeting = meetingById.get(a.engagement_meeting_id);
        return {
          eventName: meeting?.engagement_type || "Engagement meeting",
          eventDate: meeting?.meeting_date ?? "",
          status: a.status,
        };
      }),
    ].sort((a, b) => b.eventDate.localeCompare(a.eventDate));

    const pct = computePercentage(records);

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My Attendance</h1>
          <p className="text-muted-foreground">Attendance % counts Present and Late as attended</p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>{pct === null ? "No data yet" : `${pct}% attendance`}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {records.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No attendance recorded for you yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Event</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Remarks</TableHead>
                    <TableHead>Reference Materials</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records.map((r, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-medium">{r.eventName}</TableCell>
                      <TableCell>{r.eventDate}</TableCell>
                      <TableCell>
                        <Badge variant={ATTENDANCE_STATUS_BADGE_VARIANT[r.status as keyof typeof ATTENDANCE_STATUS_BADGE_VARIANT]}>
                          {ATTENDANCE_STATUS_LABELS[r.status as keyof typeof ATTENDANCE_STATUS_LABELS]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{r.remarks ?? "—"}</TableCell>
                      <TableCell>
                        <ReferenceFiles
                          agendaImageUrl={r.agendaImageUrl}
                          momUrl={r.momUrl}
                          screenshotUrls={r.screenshotUrls}
                        />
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

  const canRecord =
    user.role === "administrator" ||
    user.role === "pm_manager" ||
    user.role === "lcp" ||
    user.role === "vice_president";
  const isOrgWide = isOrgManager(user);
  const supabase = await createClient();

  const { data: allDepartments } = isOrgWide
    ? await supabase.from("departments").select("id, name").eq("is_active", true).order("name")
    : { data: [] as { id: string; name: string }[] };

  // PM Managers sit at the same tier as Senior Managers under People
  // Management, so they're considered attendance subjects too — same
  // org-wide-only scoping as allDepartments above (a department-scoped VP
  // never manages PM Managers, same as they never see every department).
  const { data: pmManagerUsers } = isOrgWide
    ? await supabase.from("users").select("id, full_name").eq("role", "pm_manager").eq("is_active", true).order("full_name")
    : { data: [] as { id: string; full_name: string }[] };

  const teamsQuery = supabase.from("teams").select("*, team_leader:users!teams_team_leader_id_fkey(id, full_name)");
  const { data: teams } =
    user.role === "senior_manager"
      ? await supabase
          .from("teams")
          .select("*, team_leader:users!teams_team_leader_id_fkey(id, full_name)")
          .eq("team_leader_id", user.id)
      : isOrgWide && departmentFilter
        ? await teamsQuery.eq("department_id", departmentFilter)
        : isOrgWide
          ? await teamsQuery
          : user.role === "vice_president" && user.departmentIds.length > 0
            ? await teamsQuery.in("department_id", user.departmentIds)
            : await teamsQuery;

  const teamIds = (teams ?? []).map((t) => t.id);
  const { data: members } =
    teamIds.length > 0
      ? await supabase.from("team_members").select("*").in("team_id", teamIds).eq("is_active", true).order("full_name")
      : { data: [] as Tables<"team_members">[] };

  const memberIds = (members ?? []).map((m) => m.id);
  const pmManagerIds = (pmManagerUsers ?? []).map((u) => u.id);
  const smUserIds = [
    ...(teams ?? []).map((t) => t.team_leader?.id).filter((id): id is string => !!id),
    ...pmManagerIds,
  ];

  const [{ data: jmRecords }, { data: smRecords }, { data: ownRecords }, { data: meetings }] = await Promise.all([
    memberIds.length > 0
      ? supabase.from("attendance").select("*").in("team_member_id", memberIds).order("event_date", { ascending: false })
      : Promise.resolve({ data: [] as Tables<"attendance">[] }),
    smUserIds.length > 0
      ? supabase.from("attendance").select("*").in("user_id", smUserIds).order("event_date", { ascending: false })
      : Promise.resolve({ data: [] as Tables<"attendance">[] }),
    user.role === "senior_manager" || user.role === "pm_manager"
      ? supabase.from("attendance").select("*").eq("user_id", user.id).order("event_date", { ascending: false })
      : Promise.resolve({ data: [] as Tables<"attendance">[] }),
    teamIds.length > 0
      ? supabase.from("engagement_meetings").select("id, team_id, meeting_date, engagement_type").in("team_id", teamIds)
      : Promise.resolve({ data: [] as Tables<"engagement_meetings">[] }),
  ]);

  const meetingById = new Map((meetings ?? []).map((m) => [m.id, m]));
  const meetingIds = (meetings ?? []).map((m) => m.id);
  const { data: engagementAttendance } =
    meetingIds.length > 0
      ? await supabase
          .from("engagement_attendance")
          .select("*")
          .in("engagement_meeting_id", meetingIds)
      : { data: [] as Tables<"engagement_attendance">[] };

  const recordsByMember = new Map<string, UnifiedRecord[]>();
  for (const r of jmRecords ?? []) {
    if (!r.team_member_id) continue;
    const list = recordsByMember.get(r.team_member_id) ?? [];
    list.push({ eventName: r.event_name, eventDate: r.event_date, status: r.status });
    recordsByMember.set(r.team_member_id, list);
  }
  for (const a of engagementAttendance ?? []) {
    const meeting = meetingById.get(a.engagement_meeting_id);
    if (!meeting) continue;
    const list = recordsByMember.get(a.team_member_id) ?? [];
    list.push({ eventName: meeting.engagement_type || "Engagement meeting", eventDate: meeting.meeting_date, status: a.status });
    recordsByMember.set(a.team_member_id, list);
  }
  for (const list of recordsByMember.values()) {
    list.sort((a, b) => b.eventDate.localeCompare(a.eventDate));
  }

  const recordsBySm = new Map<string, UnifiedRecord[]>();
  for (const r of smRecords ?? []) {
    if (!r.user_id) continue;
    const list = recordsBySm.get(r.user_id) ?? [];
    list.push({ eventName: r.event_name, eventDate: r.event_date, status: r.status });
    recordsBySm.set(r.user_id, list);
  }

  const teamById = new Map((teams ?? []).map((t) => [t.id, t]));
  const membersByTeam = new Map<string, Tables<"team_members">[]>();
  for (const m of members ?? []) {
    const list = membersByTeam.get(m.team_id) ?? [];
    list.push(m);
    membersByTeam.set(m.team_id, list);
  }

  const jmSubjects = (members ?? []).map((m) => ({ id: m.id, full_name: m.full_name, teamId: m.team_id }));
  // PM Managers have no team of their own, so any team the viewer can
  // record for works as their file-upload storage anchor — read access is
  // granted by attendance-row linkage (see engagement_files_select RLS),
  // not the folder itself.
  const pmManagerAnchorTeamId = teams?.[0]?.id ?? "";
  const smSubjects = [
    ...(teams ?? [])
      .filter((t) => t.team_leader)
      .map((t) => ({ id: t.team_leader!.id, full_name: t.team_leader!.full_name, teamId: t.id })),
    ...(pmManagerUsers ?? []).map((u) => ({
      id: u.id,
      full_name: `${u.full_name} (PM Manager)`,
      teamId: pmManagerAnchorTeamId,
    })),
  ];
  const teamGroups: AttendanceTeamGroup[] = (teams ?? [])
    .filter((t) => t.team_leader)
    .map((t) => ({
      teamId: t.id,
      departmentId: t.department_id,
      teamLeaderId: t.team_leader!.id,
      teamLeaderName: t.team_leader!.full_name,
      members: (membersByTeam.get(t.id) ?? []).map((m) => ({ id: m.id, full_name: m.full_name })),
    }));
  // The dialog's department-scoped options need names for whichever
  // departments this viewer can actually record for — org-wide managers get
  // every active department, a department-scoped VP just their own.
  const departmentOptions = isOrgWide ? (allDepartments ?? []) : user.departments.map((d) => ({ id: d.id, name: d.name }));

  const allRecords = [...recordsByMember.values(), ...recordsBySm.values()].flat();
  const statusCounts = new Map<string, number>();
  for (const r of allRecords) statusCounts.set(r.status, (statusCounts.get(r.status) ?? 0) + 1);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Attendance</h1>
          <p className="text-muted-foreground">Attendance % counts Present and Late as attended</p>
        </div>
        {canRecord && (
          <div className="flex items-center gap-2">
            <BulkAttendanceDialog
              teamGroups={teamGroups}
              departments={departmentOptions}
              pmManagers={(pmManagerUsers ?? []).map((u) => ({ id: u.id, full_name: u.full_name }))}
            />
            <AttendanceDialog jmSubjects={jmSubjects} smSubjects={smSubjects} />
          </div>
        )}
      </div>

      {isOrgWide && (
        <AttendanceFilters
          departments={allDepartments ?? []}
          currentView={view}
          currentDepartment={departmentFilter ?? "all"}
        />
      )}

      {allRecords.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Status Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <StatusPieChart
              data={ATTENDANCE_STATUSES.map((status) => ({
                name: ATTENDANCE_STATUS_LABELS[status],
                value: statusCounts.get(status) ?? 0,
                color: ATTENDANCE_STATUS_COLORS[status],
              }))}
            />
          </CardContent>
        </Card>
      )}

      {(user.role === "senior_manager" || user.role === "pm_manager") && (
        <Card>
          <CardHeader>
            <CardTitle>My Attendance</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {!ownRecords || ownRecords.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No attendance recorded for you yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Event</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Remarks</TableHead>
                    <TableHead>Reference Materials</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ownRecords.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.event_name}</TableCell>
                      <TableCell>{r.event_date}</TableCell>
                      <TableCell>
                        <Badge variant={ATTENDANCE_STATUS_BADGE_VARIANT[r.status as keyof typeof ATTENDANCE_STATUS_BADGE_VARIANT]}>
                          {ATTENDANCE_STATUS_LABELS[r.status as keyof typeof ATTENDANCE_STATUS_LABELS]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{r.remarks ?? "—"}</TableCell>
                      <TableCell>
                        <ReferenceFiles
                          agendaImageUrl={r.agenda_image_url}
                          momUrl={r.mom_url}
                          screenshotUrls={r.screenshot_urls}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {smSubjects.length > 0 && view !== "jm" && (
        <Card>
          <CardHeader>
            <CardTitle>Senior Manager Attendance</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Senior Manager</TableHead>
                  <TableHead>Attendance %</TableHead>
                  <TableHead>Events Recorded</TableHead>
                  <TableHead>Most Recent</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {smSubjects.map((sm) => {
                  const smRecords = recordsBySm.get(sm.id) ?? [];
                  const pct = computePercentage(smRecords);
                  const mostRecent = smRecords[0];
                  return (
                    <TableRow key={sm.id}>
                      <TableCell className="font-medium">{sm.full_name}</TableCell>
                      <TableCell>
                        {pct === null ? <Badge variant="outline">No data</Badge> : <Badge variant={pctBadgeVariant(pct)}>{pct}%</Badge>}
                      </TableCell>
                      <TableCell>{smRecords.length}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {mostRecent
                          ? `${mostRecent.eventName} (${mostRecent.eventDate}) — ${ATTENDANCE_STATUS_LABELS[mostRecent.status as keyof typeof ATTENDANCE_STATUS_LABELS]}`
                          : "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {view === "sm" ? null : !teams || teams.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">No teams found.</CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {[...teamById.entries()].map(([teamId, team]) => {
            const teamMembers = membersByTeam.get(teamId) ?? [];
            if (teamMembers.length === 0) return null;
            return (
              <div key={teamId} className="space-y-2">
                <h2 className="text-lg font-medium">{team.team_leader?.full_name}</h2>
                <Card>
                  <CardContent className="p-0">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Junior Manager</TableHead>
                          <TableHead>Attendance %</TableHead>
                          <TableHead>Events Recorded</TableHead>
                          <TableHead>Most Recent</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {teamMembers.map((m) => {
                          const memberRecords = recordsByMember.get(m.id) ?? [];
                          const pct = computePercentage(memberRecords);
                          const mostRecent = memberRecords[0];
                          return (
                            <TableRow key={m.id}>
                              <TableCell className="font-medium">{m.full_name}</TableCell>
                              <TableCell>
                                {pct === null ? (
                                  <Badge variant="outline">No data</Badge>
                                ) : (
                                  <Badge variant={pctBadgeVariant(pct)}>{pct}%</Badge>
                                )}
                              </TableCell>
                              <TableCell>{memberRecords.length}</TableCell>
                              <TableCell className="text-muted-foreground">
                                {mostRecent
                                  ? `${mostRecent.eventName} (${mostRecent.eventDate}) — ${ATTENDANCE_STATUS_LABELS[mostRecent.status as keyof typeof ATTENDANCE_STATUS_LABELS]}`
                                  : "—"}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
