import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { BackLink } from "@/components/shared/back-link";
import { Button } from "@/components/ui/button";
import { ATTENDANCE_STATUS_BADGE_VARIANT, ATTENDANCE_STATUS_LABELS } from "@/lib/validation/attendance";
import { FileLink } from "@/components/shared/file-link";
import { getPdpResourceFileUrl } from "@/lib/storage";
import { getPublicQuizOptions } from "@/lib/pdp-tribes/grading";
import type { PdpQuizQuestionType } from "@/lib/validation/pdp-tribes";
import { CheckinPanel } from "./checkin-panel";
import { QuizPanel } from "./quiz-panel";
import { TaskPanel } from "./task-panel";
import { eventHasStarted } from "@/lib/date";
import { pdpQuizWindowState } from "@/lib/pdp-tribes/quiz-window";

// An item is visible to this JM if it's published and either untargeted
// (visible to everyone enrolled) or specifically assigned to them.
function isVisibleToMe<T extends { is_published: boolean; assignments: { team_member_id: string }[] }>(
  item: T,
  teamMemberId: string,
) {
  return item.is_published && (item.assignments.length === 0 || item.assignments.some((a) => a.team_member_id === teamMemberId));
}

export default async function PdpSubcategoryDetailPage({
  params,
}: {
  params: Promise<{ subcategoryId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "junior_manager" || !user.team_member_id) redirect("/dashboard");

  const { subcategoryId } = await params;
  const supabase = await createClient();

  const { data: subcategory } = await supabase
    .from("pdp_subcategories")
    .select("*, category:pdp_categories(title)")
    .eq("id", subcategoryId)
    .single();
  if (!subcategory) notFound();

  const { data: enrollment } = await supabase
    .from("pdp_enrollments")
    .select("*")
    .eq("subcategory_id", subcategoryId)
    .eq("team_member_id", user.team_member_id)
    .neq("status", "withdrawn")
    .maybeSingle();
  if (!enrollment) redirect("/pdp-tribes");

  const [
    { data: resources },
    { data: checkinQuestions },
    { data: myCheckins },
    { data: quizzes },
    { data: quizQuestions },
    { data: myAttempts },
    { data: tasks },
    { data: myTaskSubmissions },
  ] = await Promise.all([
    supabase.from("pdp_resources").select("*").eq("subcategory_id", subcategoryId).order("display_order"),
    supabase
      .from("pdp_checkin_questions")
      .select("*, assignments:pdp_checkin_question_assignments(team_member_id)")
      .eq("subcategory_id", subcategoryId)
      .order("question_order"),
    supabase
      .from("pdp_checkin_submissions")
      .select("*")
      .eq("enrollment_id", enrollment.id)
      .order("submitted_at", { ascending: false }),
    supabase.from("pdp_quizzes").select("*").eq("subcategory_id", subcategoryId).order("quiz_order"),
    supabase
      .from("pdp_quiz_questions")
      .select("*, assignments:pdp_quiz_question_assignments(team_member_id)")
      .eq("subcategory_id", subcategoryId)
      .order("question_order"),
    supabase.from("pdp_quiz_attempts").select("*").eq("enrollment_id", enrollment.id).order("attempt_number", { ascending: false }),
    supabase
      .from("pdp_tasks")
      .select("*, assignments:pdp_task_assignments(team_member_id)")
      .eq("subcategory_id", subcategoryId)
      .order("task_order"),
    supabase.from("pdp_task_submissions").select("*").eq("enrollment_id", enrollment.id),
  ]);

  // Sessions for this subcategory and for its whole category (RLS returns
  // only those they're enrolled for), plus their own RSVP and the attendance
  // marked for them.
  const { data: sessions } = await supabase
    .from("calendar_events")
    .select("id, title, event_date, event_time, location_detail, pdp_category_id")
    .or(`pdp_subcategory_id.eq.${subcategoryId},pdp_category_id.eq.${subcategory.category_id}`)
    .order("event_date", { ascending: true });
  const sessionIds = (sessions ?? []).map((s) => s.id);
  const [{ data: myRsvps }, { data: mySessionMarks }] = await Promise.all([
    sessionIds.length > 0
      ? supabase
          .from("event_attendance")
          .select("calendar_event_id, is_attending")
          .in("calendar_event_id", sessionIds)
          .eq("team_member_id", user.team_member_id)
      : Promise.resolve({ data: [] as { calendar_event_id: string; is_attending: boolean }[] }),
    sessionIds.length > 0
      ? supabase
          .from("pdp_session_attendance")
          .select("calendar_event_id, status, remarks")
          .in("calendar_event_id", sessionIds)
          .eq("team_member_id", user.team_member_id)
      : Promise.resolve({ data: [] as { calendar_event_id: string; status: string; remarks: string | null }[] }),
  ]);
  const myRsvpOf = new Map((myRsvps ?? []).map((r) => [r.calendar_event_id, r.is_attending]));
  const myMarkOf = new Map((mySessionMarks ?? []).map((m) => [m.calendar_event_id, m]));
  // A session counts as done once it has started (India time) or its
  // attendance has been marked.
  const sessionDone = (s: { id: string; event_date: string; event_time: string | null }) =>
    eventHasStarted(s.event_date, s.event_time) || myMarkOf.has(s.id);
  const upcomingSessions = (sessions ?? []).filter((s) => !sessionDone(s));
  const pastSessions = (sessions ?? []).filter(sessionDone).reverse();

  const teamMemberId = user.team_member_id;
  const visibleCheckinQuestions = (checkinQuestions ?? []).filter((q) => isVisibleToMe(q, teamMemberId));
  const visibleQuizQuestions = (quizQuestions ?? []).filter((q) => isVisibleToMe(q, teamMemberId));
  const visibleTasks = (tasks ?? []).filter((t) => isVisibleToMe(t, teamMemberId));

  const publicQuizQuestions = visibleQuizQuestions.map((q) => ({
    id: q.id,
    quiz_id: q.quiz_id,
    question_text: q.question_text,
    question_type: q.question_type as PdpQuizQuestionType,
    points: q.points,
    publicOptions: getPublicQuizOptions(q.question_type as PdpQuizQuestionType, (q.options as Record<string, unknown>) ?? {}),
  }));

  const submissionsByTaskId = new Map((myTaskSubmissions ?? []).map((s) => [s.task_id, s]));

  const isDone = enrollment.status === "certified";
  // Each quiz with at least one question visible to this JM, with its latest
  // attempt (a passing one if there is one — a passed quiz isn't retaken,
  // nor is any attempted quiz unless its responsibles allow retakes).
  const myQuizzes = (quizzes ?? [])
    .map((quiz) => {
      const attempts = (myAttempts ?? []).filter((a) => a.quiz_id === quiz.id);
      return {
        quiz,
        windowState: pdpQuizWindowState(quiz),
        questions: publicQuizQuestions.filter((q) => q.quiz_id === quiz.id),
        lastAttempt: attempts.find((a) => a.passed) ?? attempts[0] ?? null,
      };
    })
    .filter((q) => q.questions.length > 0);

  return (
    <div className="space-y-6">
      <div>
        <BackLink href="/pdp-tribes" label="Back to PDP Tribes" />
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{subcategory.title}</h1>
          <Badge variant={isDone ? "success" : "outline"}>
            {enrollment.status === "certified" ? "Certified" : enrollment.status === "quiz_passed" ? "Quizzes passed" : "In progress"}
          </Badge>
        </div>
        <p className="text-muted-foreground">{subcategory.category?.title}</p>
      </div>

      {enrollment.certificate_url && (
        <Card>
          <CardHeader>
            <CardTitle>Your certificate</CardTitle>
          </CardHeader>
          <CardContent>
            <a href={enrollment.certificate_url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
              Download your certificate (PDF)
            </a>
          </CardContent>
        </Card>
      )}

      {(sessions ?? []).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Sessions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {upcomingSessions.length > 0 && (
              <ul className="space-y-2">
                {upcomingSessions.map((s) => {
                  const rsvp = myRsvpOf.get(s.id);
                  return (
                    <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
                      <div>
                        <p className="font-medium">
                          {s.title}
                          {s.pdp_category_id && <span className="text-muted-foreground text-xs font-normal"> · whole category</span>}
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {s.event_date}
                          {s.event_time ? ` at ${s.event_time.slice(0, 5)}` : ""}
                          {s.location_detail ? ` · ${s.location_detail}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {rsvp !== undefined && (
                          <Badge variant={rsvp ? "success" : "destructive"}>{rsvp ? "You're attending" : "Not attending"}</Badge>
                        )}
                        <Button
                          size="sm"
                          variant={rsvp === undefined ? "default" : "outline"}
                          nativeButton={false}
                          render={<Link href={`/calendar/${s.id}/rsvp`} prefetch={false} />}
                        >
                          {rsvp === undefined ? "RSVP" : "Change RSVP"}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {pastSessions.length > 0 && (
              <div className="space-y-1">
                <p className="text-muted-foreground text-xs font-medium">Past sessions</p>
                <ul className="divide-y">
                  {pastSessions.map((s) => {
                    const mark = myMarkOf.get(s.id);
                    const status = mark?.status as keyof typeof ATTENDANCE_STATUS_LABELS | undefined;
                    return (
                      <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                        <span>
                          {s.title} <span className="text-muted-foreground">· {s.event_date}</span>
                          {mark?.remarks && <span className="text-muted-foreground"> · {mark.remarks}</span>}
                        </span>
                        {status ? (
                          <Badge variant={ATTENDANCE_STATUS_BADGE_VARIANT[status]}>{ATTENDANCE_STATUS_LABELS[status]}</Badge>
                        ) : (
                          <Badge variant="outline">Not marked yet</Badge>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Resources</CardTitle>
        </CardHeader>
        <CardContent>
          {!resources || resources.length === 0 ? (
            <p className="text-muted-foreground text-sm">No resources added yet.</p>
          ) : (
            <ul className="space-y-1">
              {resources.map((r) => (
                <li key={r.id}>
                  {r.resource_type === "link" && r.url ? (
                    <a href={r.url} target="_blank" rel="noreferrer" className="text-primary text-sm hover:underline">
                      {r.title}
                    </a>
                  ) : r.file_key ? (
                    <FileLink path={r.file_key} label={r.title} resolveUrl={getPdpResourceFileUrl} />
                  ) : (
                    r.title
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {visibleCheckinQuestions.length > 0 && (
        <CheckinPanel
          enrollmentId={enrollment.id}
          questions={visibleCheckinQuestions}
          history={myCheckins ?? []}
        />
      )}

      {visibleTasks.length > 0 && (
        <TaskPanel enrollmentId={enrollment.id} tasks={visibleTasks} submissionsByTaskId={submissionsByTaskId} />
      )}

      {myQuizzes.map(({ quiz, windowState, questions, lastAttempt }) => (
        <QuizPanel
          key={quiz.id}
          enrollmentId={enrollment.id}
          quiz={quiz}
          windowState={windowState}
          questions={windowState === "open" && (!lastAttempt || (!lastAttempt.passed && quiz.allow_retakes)) ? questions : []}
          passThresholdPct={subcategory.pass_threshold_pct}
          lastAttempt={lastAttempt}
        />
      ))}
    </div>
  );
}
