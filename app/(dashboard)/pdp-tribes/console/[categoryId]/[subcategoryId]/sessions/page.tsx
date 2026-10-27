import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BackLink } from "@/components/shared/back-link";
import { getEffectiveTribeLeaderIds, getSchedulableTribes } from "@/lib/pdp-tribes/access";
import { getEnrolledMemberContacts } from "@/lib/pdp-tribes/member-names";
import { ATTENDANCE_STATUSES, ATTENDANCE_STATUS_BADGE_VARIANT, ATTENDANCE_STATUS_LABELS } from "@/lib/validation/attendance";
import { AddEventDialog } from "@/app/(dashboard)/calendar/event-dialogs";
import { MarkSessionAttendance, type SessionRosterRow } from "./mark-session-attendance";

const PDP_TRIBE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

// A tribe's sessions (calendar events shared with the tribe): who RSVP'd,
// and marking who actually came.
export default async function PdpSubcategorySessionsPage({
  params,
}: {
  params: Promise<{ categoryId: string; subcategoryId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const canManage = PDP_TRIBE_MANAGER_ROLES.includes(user.role);
  if (!canManage && user.role !== "senior_manager") redirect("/dashboard");

  const { categoryId, subcategoryId } = await params;
  const supabase = await createClient();
  const { data: subcategory } = await supabase
    .from("pdp_subcategories")
    .select("*, category:pdp_categories(title)")
    .eq("id", subcategoryId)
    .single();
  if (!subcategory) notFound();
  if (!canManage) {
    const leaderIds = await getEffectiveTribeLeaderIds(supabase, subcategoryId, subcategory.category_id);
    if (!leaderIds.includes(user.id)) redirect("/pdp-tribes/console");
  }

  const [{ data: sessions }, { data: enrollments }] = await Promise.all([
    supabase
      .from("calendar_events")
      .select("id, title, event_date, event_time, mode, location_detail")
      .eq("pdp_subcategory_id", subcategoryId)
      .order("event_date", { ascending: false })
      .order("event_time", { ascending: false, nullsFirst: false }),
    supabase
      .from("pdp_enrollments")
      .select("team_member_id, status")
      .eq("subcategory_id", subcategoryId)
      .neq("status", "withdrawn"),
  ]);
  const sessionIds = (sessions ?? []).map((s) => s.id);
  const [{ data: rsvps }, { data: marks }, contacts, tribes] = await Promise.all([
    sessionIds.length > 0
      ? supabase.from("event_attendance").select("calendar_event_id, team_member_id, is_attending, reason").in("calendar_event_id", sessionIds)
      : Promise.resolve({ data: [] as { calendar_event_id: string; team_member_id: string | null; is_attending: boolean; reason: string | null }[] }),
    sessionIds.length > 0
      ? supabase.from("pdp_session_attendance").select("*").in("calendar_event_id", sessionIds)
      : Promise.resolve({ data: [] as { calendar_event_id: string; team_member_id: string; status: string; remarks: string | null }[] }),
    getEnrolledMemberContacts((enrollments ?? []).map((e) => e.team_member_id)),
    getSchedulableTribes(createAdminClient(), user),
  ]);

  const members = (enrollments ?? [])
    .map((e) => ({ id: e.team_member_id, name: contacts.get(e.team_member_id)?.full_name ?? "—" }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const thisTribe = tribes.filter((t) => t.id === subcategoryId);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <BackLink href={`/pdp-tribes/console/${categoryId}`} label="Back to subcategories" />
          <h1 className="text-2xl font-semibold tracking-tight">{subcategory.title} — Sessions</h1>
          <p className="text-muted-foreground">
            Sessions shared with this tribe in the calendar. Enrolled Junior Managers RSVP themselves; mark who actually
            came here.
          </p>
        </div>
        {thisTribe.length > 0 && (
          <AddEventDialog role={user.role} tribes={thisTribe} defaultTribeId={subcategoryId} triggerLabel="Schedule a session" />
        )}
      </div>

      {(sessions ?? []).length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground p-6 text-sm">
            No sessions yet. Schedule one here or from the Calendar (choose &quot;A PDP tribe&quot; under Who can see this).
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {(sessions ?? []).map((s) => {
            const sessionRsvps = (rsvps ?? []).filter((r) => r.calendar_event_id === s.id && r.team_member_id);
            const sessionMarks = (marks ?? []).filter((m) => m.calendar_event_id === s.id);
            const rsvpOf = new Map(sessionRsvps.map((r) => [r.team_member_id!, r]));
            const markOf = new Map(sessionMarks.map((m) => [m.team_member_id, m]));
            const roster: SessionRosterRow[] = members.map((m) => ({
              teamMemberId: m.id,
              name: m.name,
              rsvp: rsvpOf.has(m.id) ? (rsvpOf.get(m.id)!.is_attending ? "attending" : "not_attending") : null,
              rsvpReason: rsvpOf.get(m.id)?.reason ?? null,
              status: (markOf.get(m.id)?.status as SessionRosterRow["status"]) ?? null,
              remarks: markOf.get(m.id)?.remarks ?? null,
            }));
            const attending = sessionRsvps.filter((r) => r.is_attending).length;
            const counts = new Map<string, number>();
            for (const m of sessionMarks) counts.set(m.status, (counts.get(m.status) ?? 0) + 1);
            const upcoming = s.event_date >= today;
            return (
              <Card key={s.id}>
                <CardContent className="flex flex-wrap items-center gap-4 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {s.title}
                      {upcoming && (
                        <Badge variant="outline" className="ml-2">
                          Upcoming
                        </Badge>
                      )}
                    </p>
                    <p className="text-muted-foreground text-sm">
                      {s.event_date}
                      {s.event_time ? ` at ${s.event_time.slice(0, 5)}` : ""}
                      {s.location_detail ? ` · ${s.location_detail}` : ""}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      RSVPs: {attending} attending · {sessionRsvps.length - attending} not attending ·{" "}
                      {members.length - sessionRsvps.length} no reply
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {sessionMarks.length === 0 ? (
                      <Badge variant="outline">Attendance not marked</Badge>
                    ) : (
                      ATTENDANCE_STATUSES.filter((st) => counts.get(st)).map((st) => (
                        <Badge key={st} variant={ATTENDANCE_STATUS_BADGE_VARIANT[st]}>
                          {counts.get(st)} {ATTENDANCE_STATUS_LABELS[st]}
                        </Badge>
                      ))
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/calendar/${s.id}/rsvp`} prefetch={false} />}>
                      RSVPs
                    </Button>
                    <MarkSessionAttendance
                      calendarEventId={s.id}
                      title={s.title}
                      date={s.event_date}
                      roster={roster}
                      alreadyMarked={sessionMarks.length > 0}
                    />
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
