import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BackLink } from "@/components/shared/back-link";
import { FileLink } from "@/components/shared/file-link";
import { getPdpResourceFileUrl } from "@/lib/storage";
import { getPublicQuizOptions } from "@/lib/pdp-tribes/grading";
import type { PdpQuizQuestionType } from "@/lib/validation/pdp-tribes";
import { CheckinPanel } from "./checkin-panel";
import { QuizPanel } from "./quiz-panel";
import { TaskPanel } from "./task-panel";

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

  const teamMemberId = user.team_member_id;
  const visibleCheckinQuestions = (checkinQuestions ?? []).filter((q) => isVisibleToMe(q, teamMemberId));
  const visibleQuizQuestions = (quizQuestions ?? []).filter((q) => isVisibleToMe(q, teamMemberId));
  const visibleTasks = (tasks ?? []).filter((t) => isVisibleToMe(t, teamMemberId));

  const publicQuizQuestions = visibleQuizQuestions.map((q) => ({
    id: q.id,
    question_text: q.question_text,
    question_type: q.question_type as PdpQuizQuestionType,
    points: q.points,
    publicOptions: getPublicQuizOptions(q.question_type as PdpQuizQuestionType, (q.options as Record<string, unknown>) ?? {}),
  }));

  const submissionsByTaskId = new Map((myTaskSubmissions ?? []).map((s) => [s.task_id, s]));

  const isDone = enrollment.status === "certified";
  // The quiz itself only needs to be taken once — once passed, show the
  // result instead of the retake form. Certification is now a separate,
  // manual decision, so this no longer implies "done" overall.
  const quizDone = enrollment.status === "quiz_passed" || enrollment.status === "certified";

  return (
    <div className="space-y-6">
      <div>
        <BackLink href="/pdp-tribes" label="Back to PDP Tribes" />
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{subcategory.title}</h1>
          <Badge variant={isDone ? "success" : "outline"}>
            {enrollment.status === "certified" ? "Certified" : enrollment.status === "quiz_passed" ? "Quiz passed" : "In progress"}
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

      {publicQuizQuestions.length > 0 && !quizDone && (
        <QuizPanel
          enrollmentId={enrollment.id}
          questions={publicQuizQuestions}
          passThresholdPct={subcategory.pass_threshold_pct}
          lastAttempt={myAttempts?.[0] ?? null}
        />
      )}

      {publicQuizQuestions.length > 0 && quizDone && myAttempts && myAttempts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Quiz result</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm">
              {myAttempts[0].score} / {myAttempts[0].max_score} — {myAttempts[0].passed ? "Passed" : "Failed"}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
