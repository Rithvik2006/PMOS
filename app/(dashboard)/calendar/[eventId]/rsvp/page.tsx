import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Button } from "@/components/ui/button";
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
import { RsvpForm } from "./rsvp-form";
import { OwnRsvpForm } from "./own-rsvp-form";

export default async function EventRsvpPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { eventId } = await params;
  const supabase = await createClient();

  const { data: event } = await supabase.from("calendar_events").select("*").eq("id", eventId).single();
  if (!event) notFound();

  const { data: questionsData } = await supabase
    .from("event_questions")
    .select("id, question_text")
    .eq("calendar_event_id", eventId)
    .order("question_order", { ascending: true });
  const questions = questionsData ?? [];

  // Org-wide view — every role, including Junior Managers, can see who's
  // attending and why. The joined team_member/team/leader names span teams
  // the viewer doesn't otherwise have read access to (team_members/teams
  // RLS is own-team-only for a Senior Manager), so this narrow read goes
  // through the admin client, same basis as lib/rewards-public-data.ts.
  const admin = createAdminClient();
  const { data: responses } = await admin
    .from("event_attendance")
    .select(
      "*, team_member:team_members(id, full_name, team_id, teams(team_leader_id, team_leader:users!teams_team_leader_id_fkey(full_name))), user:users!event_attendance_user_id_fkey(id, full_name)",
    )
    .eq("calendar_event_id", eventId);

  let ownTeamMembers: { id: string; full_name: string }[] = [];
  const ownResponseByMember = new Map<
    string,
    { is_attending: boolean; reason: string | null; answers: Record<string, boolean> }
  >();
  let ownSelfResponse: { is_attending: boolean; reason: string | null; answers: Record<string, boolean> } | null =
    null;
  if (user.role === "senior_manager") {
    const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", user.id).single();
    const { data: members } = team
      ? await supabase
          .from("team_members")
          .select("id, full_name")
          .eq("team_id", team.id)
          .eq("is_active", true)
          .order("full_name")
      : { data: [] as { id: string; full_name: string }[] };
    ownTeamMembers = members ?? [];

    for (const r of responses ?? []) {
      if (r.team_member_id && r.team_member?.team_id === team?.id) {
        ownResponseByMember.set(r.team_member_id, {
          is_attending: r.is_attending,
          reason: r.reason,
          answers: (r.answers as Record<string, boolean>) ?? {},
        });
      }
      if (r.user_id === user.id) {
        ownSelfResponse = {
          is_attending: r.is_attending,
          reason: r.reason,
          answers: (r.answers as Record<string, boolean>) ?? {},
        };
      }
    }
  }

  // A Junior Manager RSVPs for themselves to their own PDP tribe's sessions
  // (RLS only shows them tribe events of tribes they're enrolled in).
  const isTribeSession = event.visibility === "pdp_tribe";
  const jmCanRsvp = isTribeSession && user.role === "junior_manager" && !!user.team_member_id;
  const jmOwnResponse = jmCanRsvp
    ? (responses ?? []).find((r) => r.team_member_id === user.team_member_id) ?? null
    : null;
  const { data: tribe } =
    isTribeSession && event.pdp_subcategory_id
      ? await admin.from("pdp_subcategories").select("title").eq("id", event.pdp_subcategory_id).maybeSingle()
      : isTribeSession && event.pdp_category_id
        ? await admin
            .from("pdp_categories")
            .select("title")
            .eq("id", event.pdp_category_id)
            .maybeSingle()
            .then((r) => ({ data: r.data ? { title: `${r.data.title} (whole category)` } : null }))
        : { data: null };

  const responseRows = (responses ?? [])
    .map((r) => ({
      id: r.id,
      memberName: r.team_member?.full_name ?? r.user?.full_name ?? "—",
      teamLeaderName: r.team_member?.teams?.team_leader?.full_name ?? r.user?.full_name ?? "—",
      isAttending: r.is_attending,
      reason: r.reason,
      answers: (r.answers as Record<string, boolean>) ?? {},
    }))
    .sort((a, b) => a.teamLeaderName.localeCompare(b.teamLeaderName) || a.memberName.localeCompare(b.memberName));

  const attendingCount = responseRows.filter((r) => r.isAttending).length;
  const notAttendingCount = responseRows.filter((r) => !r.isAttending).length;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/calendar" />}>
          <ArrowLeft className="size-4" />
          Back to Calendar
        </Button>
      </div>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{event.title}</h1>
        <p className="text-muted-foreground">
          {event.event_date}
          {event.event_time ? ` at ${event.event_time}` : ""} · RSVP
          {tribe && ` · PDP tribe session for ${tribe.title}`}
        </p>
        {event.form_link && (
          <a
            href={event.form_link}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary mt-2 inline-flex items-center gap-1 text-sm hover:underline"
          >
            Fill the RSVP form <ExternalLink className="size-3.5" />
          </a>
        )}
      </div>

      {jmCanRsvp && (
        <Card>
          <CardHeader>
            <CardTitle>Will you be there?</CardTitle>
          </CardHeader>
          <CardContent>
            <OwnRsvpForm
              calendarEventId={eventId}
              questions={questions}
              variant="tribe_jm"
              existing={
                jmOwnResponse
                  ? {
                      is_attending: jmOwnResponse.is_attending,
                      reason: jmOwnResponse.reason,
                      answers: (jmOwnResponse.answers as Record<string, boolean>) ?? {},
                    }
                  : null
              }
            />
          </CardContent>
        </Card>
      )}

      {user.role === "senior_manager" && !isTribeSession && (
        <Card>
          <CardHeader>
            <CardTitle>Your attendance</CardTitle>
          </CardHeader>
          <CardContent>
            <OwnRsvpForm calendarEventId={eventId} questions={questions} existing={ownSelfResponse} />
          </CardContent>
        </Card>
      )}

      {user.role === "senior_manager" && !isTribeSession && (
        <Card>
          <CardHeader>
            <CardTitle>Mark your team&apos;s attendance</CardTitle>
          </CardHeader>
          <CardContent>
            {ownTeamMembers.length === 0 ? (
              <p className="text-muted-foreground text-sm">You have no Junior Managers to mark.</p>
            ) : (
              <RsvpForm
                calendarEventId={eventId}
                members={ownTeamMembers}
                questions={questions}
                existing={Object.fromEntries(ownResponseByMember)}
              />
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>
            Everyone&apos;s attendance
            {responseRows.length > 0 && (
              <span className="text-muted-foreground ml-2 text-sm font-normal">
                {attendingCount} attending · {notAttendingCount} not attending
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {responseRows.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No responses recorded yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Junior Manager</TableHead>
                  <TableHead>Team Leader</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Reason</TableHead>
                  {questions.map((q) => (
                    <TableHead key={q.id}>{q.question_text}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {responseRows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.memberName}</TableCell>
                    <TableCell>{r.teamLeaderName}</TableCell>
                    <TableCell>
                      <Badge variant={r.isAttending ? "success" : "destructive"}>
                        {r.isAttending ? "Attending" : "Not attending"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground max-w-[280px] whitespace-normal break-words text-sm">
                      {r.reason ?? "—"}
                    </TableCell>
                    {questions.map((q) => (
                      <TableCell key={q.id}>
                        {q.id in r.answers ? (
                          <Badge variant={r.answers[q.id] ? "success" : "destructive"}>
                            {r.answers[q.id] ? "Yes" : "No"}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    ))}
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
