import "server-only";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database.types";
import { createAdminClient } from "@/lib/supabase/admin";
import { eventHasStarted } from "@/lib/date";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getEnrolledMemberContacts } from "@/lib/pdp-tribes/member-names";
import { ATTENDANCE_STATUSES, ATTENDANCE_STATUS_BADGE_VARIANT, ATTENDANCE_STATUS_LABELS } from "@/lib/validation/attendance";
import { MarkSessionAttendance, type SessionRosterRow } from "./mark-session-attendance";

type SB = SupabaseClient<Database>;

export type SessionView = {
  id: string;
  title: string;
  date: string;
  time: string | null;
  location: string | null;
  scope: string; // "Whole category" or the subcategory's name
  roster: SessionRosterRow[];
  rsvpAttending: number;
  rsvpNotAttending: number;
  marks: Map<string, number>;
  marked: boolean;
};

// PDP sessions in a category: the category-wide ones and those of the given
// subcategories, each with its roster (who's enrolled for it), RSVPs and
// marked attendance. Call only after checking the viewer may manage them —
// names come from the service role.
export async function loadSessions(
  supabase: SB,
  opts: { categoryId: string; subcategoryIds: string[]; includeCategoryWide: boolean },
): Promise<SessionView[]> {
  const admin = createAdminClient();
  const filters = [
    ...(opts.includeCategoryWide ? [`pdp_category_id.eq.${opts.categoryId}`] : []),
    ...(opts.subcategoryIds.length > 0 ? [`pdp_subcategory_id.in.(${opts.subcategoryIds.join(",")})`] : []),
  ];
  if (filters.length === 0) return [];
  const { data: sessions } = await supabase
    .from("calendar_events")
    .select("id, title, event_date, event_time, location_detail, pdp_category_id, pdp_subcategory_id")
    .or(filters.join(","))
    .order("event_date", { ascending: false })
    .order("event_time", { ascending: false, nullsFirst: false });
  if (!sessions || sessions.length === 0) return [];

  const sessionIds = sessions.map((s) => s.id);
  const { data: subs } = await admin.from("pdp_subcategories").select("id, title").eq("category_id", opts.categoryId);
  const subTitle = new Map((subs ?? []).map((s) => [s.id, s.title]));
  const [{ data: enrollments }, { data: rsvps }, { data: marks }] = await Promise.all([
    admin
      .from("pdp_enrollments")
      .select("team_member_id, subcategory_id")
      .in("subcategory_id", [...subTitle.keys()].length > 0 ? [...subTitle.keys()] : ["00000000-0000-0000-0000-000000000000"])
      .neq("status", "withdrawn"),
    supabase.from("event_attendance").select("calendar_event_id, team_member_id, is_attending, reason").in("calendar_event_id", sessionIds),
    supabase.from("pdp_session_attendance").select("*").in("calendar_event_id", sessionIds),
  ]);
  const contacts = await getEnrolledMemberContacts((enrollments ?? []).map((e) => e.team_member_id));

  return sessions.map((s) => {
    const enrolled = (enrollments ?? []).filter((e) => (s.pdp_subcategory_id ? e.subcategory_id === s.pdp_subcategory_id : true));
    const rsvpOf = new Map(
      (rsvps ?? []).filter((r) => r.calendar_event_id === s.id && r.team_member_id).map((r) => [r.team_member_id!, r]),
    );
    const markOf = new Map((marks ?? []).filter((m) => m.calendar_event_id === s.id).map((m) => [m.team_member_id, m]));
    const roster: SessionRosterRow[] = enrolled
      .map((e) => ({
        teamMemberId: e.team_member_id,
        name: contacts.get(e.team_member_id)?.full_name ?? "—",
        group: s.pdp_category_id ? subTitle.get(e.subcategory_id) : undefined,
        rsvp: rsvpOf.has(e.team_member_id) ? (rsvpOf.get(e.team_member_id)!.is_attending ? ("attending" as const) : ("not_attending" as const)) : null,
        rsvpReason: rsvpOf.get(e.team_member_id)?.reason ?? null,
        status: (markOf.get(e.team_member_id)?.status as SessionRosterRow["status"]) ?? null,
        remarks: markOf.get(e.team_member_id)?.remarks ?? null,
      }))
      .sort((a, b) => (a.group ?? "").localeCompare(b.group ?? "") || a.name.localeCompare(b.name));
    const counts = new Map<string, number>();
    for (const m of markOf.values()) counts.set(m.status, (counts.get(m.status) ?? 0) + 1);
    const enrolledIds = new Set(enrolled.map((e) => e.team_member_id));
    const sessionRsvps = [...rsvpOf.values()].filter((r) => enrolledIds.has(r.team_member_id!));
    return {
      id: s.id,
      title: s.title,
      date: s.event_date,
      time: s.event_time,
      location: s.location_detail,
      scope: s.pdp_category_id ? "Whole category" : (subTitle.get(s.pdp_subcategory_id ?? "") ?? "—"),
      roster,
      rsvpAttending: sessionRsvps.filter((r) => r.is_attending).length,
      rsvpNotAttending: sessionRsvps.filter((r) => !r.is_attending).length,
      marks: counts,
      marked: markOf.size > 0,
    };
  });
}

export function SessionsList({ sessions, emptyHint }: { sessions: SessionView[]; emptyHint: string }) {
  if (sessions.length === 0) {
    return (
      <Card>
        <CardContent className="text-muted-foreground p-6 text-sm">{emptyHint}</CardContent>
      </Card>
    );
  }
  return (
    <div className="space-y-3">
      {sessions.map((s) => {
        const noReply = s.roster.length - s.rsvpAttending - s.rsvpNotAttending;
        return (
          <Card key={s.id}>
            <CardContent className="flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {s.title}
                  <Badge variant="secondary" className="ml-2">
                    {s.scope}
                  </Badge>
                  {!eventHasStarted(s.date, s.time) && (
                    <Badge variant="outline" className="ml-1">
                      Upcoming
                    </Badge>
                  )}
                </p>
                <p className="text-muted-foreground text-sm">
                  {s.date}
                  {s.time ? ` at ${s.time.slice(0, 5)}` : ""}
                  {s.location ? ` · ${s.location}` : ""}
                </p>
                <p className="text-muted-foreground text-xs">
                  {s.roster.length} enrolled · RSVPs: {s.rsvpAttending} attending · {s.rsvpNotAttending} not attending · {noReply} no reply
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                {!s.marked ? (
                  <Badge variant="outline">Attendance not marked</Badge>
                ) : (
                  ATTENDANCE_STATUSES.filter((st) => s.marks.get(st)).map((st) => (
                    <Badge key={st} variant={ATTENDANCE_STATUS_BADGE_VARIANT[st]}>
                      {s.marks.get(st)} {ATTENDANCE_STATUS_LABELS[st]}
                    </Badge>
                  ))
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/calendar/${s.id}/rsvp`} prefetch={false} />}>
                  RSVPs
                </Button>
                <MarkSessionAttendance calendarEventId={s.id} title={s.title} date={s.date} roster={s.roster} alreadyMarked={s.marked} />
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
