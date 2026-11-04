import { redirect, notFound } from "next/navigation";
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { BackLink } from "@/components/shared/back-link";
import { FileLink } from "@/components/shared/file-link";
import { getPdpResourceFileUrl } from "@/lib/storage";
import { getEffectiveTribeLeaderIds } from "@/lib/pdp-tribes/access";
import { getEnrolledMemberNames } from "@/lib/pdp-tribes/member-names";
import { AddResourceDialog, DeleteResourceButton } from "./resource-dialogs";
import { AddCheckinQuestionDialog, EditCheckinQuestionDialog, DeleteCheckinQuestionButton } from "./checkin-question-dialogs";
import { AddQuizQuestionDialog, EditQuizQuestionDialog, DeleteQuizQuestionButton } from "./quiz-question-dialogs";
import { AddQuizDialog, EditQuizDialog, DeleteQuizButton } from "./quiz-dialogs";
import { formatIST } from "@/lib/date";
import { pdpQuizWindowState } from "@/lib/pdp-tribes/quiz-window";
import { AddTaskDialog, EditTaskDialog, DeleteTaskButton } from "./task-dialogs";
import { PDP_QUIZ_QUESTION_TYPE_LABELS, type PdpQuizQuestionType, type PdpResourceType } from "@/lib/validation/pdp-tribes";

const PDP_TRIBE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

function AssignedToBadge({ count, total }: { count: number; total: number }) {
  return <Badge variant="outline">{count === 0 ? "All" : `${count} of ${total}`}</Badge>;
}

function VisibleBadge({ isPublished }: { isPublished: boolean }) {
  return <Badge variant={isPublished ? "success" : "outline"}>{isPublished ? "Visible" : "Draft"}</Badge>;
}

export default async function PdpSubcategoryBuildPage({
  params,
}: {
  params: Promise<{ categoryId: string; subcategoryId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const canManage = PDP_TRIBE_MANAGER_ROLES.includes(user.role);
  const isTribeLeader = user.role === "senior_manager";
  if (!canManage && !isTribeLeader) redirect("/dashboard");

  const { categoryId, subcategoryId } = await params;
  const supabase = await createClient();

  const { data: subcategory } = await supabase
    .from("pdp_subcategories")
    .select("*, category:pdp_categories(*)")
    .eq("id", subcategoryId)
    .single();
  if (!subcategory || !subcategory.category) notFound();

  if (!canManage) {
    const leaderIds = await getEffectiveTribeLeaderIds(supabase, subcategoryId, subcategory.category_id);
    if (!leaderIds.includes(user.id)) redirect("/pdp-tribes/console");
  }

  const [
    { data: resources },
    { data: checkinQuestions },
    { data: quizzes },
    { data: quizQuestions },
    { data: tasks },
    { data: enrollments },
  ] = await Promise.all([
      supabase.from("pdp_resources").select("*").eq("subcategory_id", subcategoryId).order("display_order"),
      supabase
        .from("pdp_checkin_questions")
        .select("*, assignments:pdp_checkin_question_assignments(team_member_id)")
        .eq("subcategory_id", subcategoryId)
        .order("question_order"),
      supabase.from("pdp_quizzes").select("*").eq("subcategory_id", subcategoryId).order("quiz_order"),
      supabase
        .from("pdp_quiz_questions")
        .select("*, assignments:pdp_quiz_question_assignments(team_member_id)")
        .eq("subcategory_id", subcategoryId)
        .order("question_order"),
      supabase
        .from("pdp_tasks")
        .select("*, assignments:pdp_task_assignments(team_member_id)")
        .eq("subcategory_id", subcategoryId)
        .order("task_order"),
      supabase
        .from("pdp_enrollments")
        .select("team_member_id")
        .eq("subcategory_id", subcategoryId)
        .neq("status", "withdrawn"),
    ]);

  // Names via the service role: a tribe responsible's own RLS only covers
  // JMs on their team, but anyone in the tribe can be enrolled.
  const memberNames = await getEnrolledMemberNames((enrollments ?? []).map((e) => e.team_member_id));
  const members = (enrollments ?? [])
    .filter((e) => memberNames.has(e.team_member_id))
    .map((e) => ({ team_member_id: e.team_member_id, full_name: memberNames.get(e.team_member_id)! }));

  return (
    <div className="space-y-6">
      <div>
        <BackLink href={`/pdp-tribes/console/${categoryId}`} label="Back to subcategories" />
        <h1 className="text-2xl font-semibold tracking-tight">{subcategory.title}</h1>
        <p className="text-muted-foreground">{subcategory.category.title}</p>
      </div>

      <Tabs defaultValue="resources">
        <TabsList>
          <TabsTrigger value="resources">Resources</TabsTrigger>
          <TabsTrigger value="checkins">Check-in questions</TabsTrigger>
          <TabsTrigger value="quiz">Quizzes</TabsTrigger>
          <TabsTrigger value="tasks">Tasks</TabsTrigger>
        </TabsList>

        <TabsContent value="resources">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Resources</CardTitle>
              <AddResourceDialog subcategoryId={subcategoryId} />
            </CardHeader>
            <CardContent className="p-0">
              {!resources || resources.length === 0 ? (
                <p className="text-muted-foreground p-6 text-sm">No resources added yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Title</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Open</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {resources.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">{r.title}</TableCell>
                        <TableCell>{r.resource_type === "link" ? "Link" : "File"}</TableCell>
                        <TableCell>
                          {r.resource_type === "link" && r.url ? (
                            <a href={r.url} target="_blank" rel="noreferrer" className="text-primary text-sm hover:underline">
                              {r.url}
                            </a>
                          ) : r.file_key ? (
                            <FileLink path={r.file_key} label="Open file" resolveUrl={getPdpResourceFileUrl} />
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <DeleteResourceButton
                            id={r.id}
                            subcategoryId={subcategoryId}
                            resourceType={r.resource_type as PdpResourceType}
                            fileKey={r.file_key}
                            title={r.title}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="checkins">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Check-in questions</CardTitle>
              <AddCheckinQuestionDialog subcategoryId={subcategoryId} members={members} />
            </CardHeader>
            <CardContent className="p-0">
              {!checkinQuestions || checkinQuestions.length === 0 ? (
                <p className="text-muted-foreground p-6 text-sm">No check-in questions added yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Question</TableHead>
                      <TableHead>Visible</TableHead>
                      <TableHead>Assigned to</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {checkinQuestions.map((q) => (
                      <TableRow key={q.id}>
                        <TableCell className="font-medium">{q.question_text}</TableCell>
                        <TableCell>
                          <VisibleBadge isPublished={q.is_published} />
                        </TableCell>
                        <TableCell>
                          <AssignedToBadge count={q.assignments.length} total={members.length} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <EditCheckinQuestionDialog question={q} members={members} />
                            <DeleteCheckinQuestionButton id={q.id} subcategoryId={subcategoryId} />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="quiz" className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-muted-foreground text-sm">
              {(quizzes ?? []).length === 0
                ? "No quizzes yet."
                : `${quizzes!.length} quiz${quizzes!.length === 1 ? "" : "zes"}`}
            </p>
            <AddQuizDialog subcategoryId={subcategoryId} />
          </div>
          {(quizzes ?? []).map((quiz) => {
            const questions = (quizQuestions ?? []).filter((q) => q.quiz_id === quiz.id);
            const windowState = pdpQuizWindowState(quiz);
            return (
              <Card key={quiz.id}>
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <CardTitle className="flex flex-wrap items-center gap-2">
                      {quiz.title}
                      {quiz.is_timed ? (
                        <Badge variant={windowState === "open" ? "success" : "outline"}>
                          {windowState === "open" ? "Open now" : windowState === "upcoming" ? "Not open yet" : "Closed"}
                        </Badge>
                      ) : (
                        <Badge variant="outline">Not timed</Badge>
                      )}
                      <Badge variant="outline">{quiz.allow_retakes ? "Retakes allowed" : "One attempt"}</Badge>
                    </CardTitle>
                    {quiz.is_timed && (
                      <p className="text-muted-foreground text-xs">
                        {formatIST(quiz.starts_at)} → {formatIST(quiz.ends_at)}
                      </p>
                    )}
                    {quiz.description && <p className="text-muted-foreground text-sm whitespace-pre-line">{quiz.description}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <AddQuizQuestionDialog subcategoryId={subcategoryId} quizId={quiz.id} members={members} />
                    <EditQuizDialog quiz={quiz} />
                    <DeleteQuizButton quiz={quiz} />
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {questions.length === 0 ? (
                    <p className="text-muted-foreground p-6 text-sm">No questions in this quiz yet.</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Question</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Points</TableHead>
                          <TableHead>Visible</TableHead>
                          <TableHead>Assigned to</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {questions.map((q) => (
                          <TableRow key={q.id}>
                            <TableCell className="font-medium">{q.question_text}</TableCell>
                            <TableCell>{PDP_QUIZ_QUESTION_TYPE_LABELS[q.question_type as PdpQuizQuestionType]}</TableCell>
                            <TableCell>{q.points}</TableCell>
                            <TableCell>
                              <VisibleBadge isPublished={q.is_published} />
                            </TableCell>
                            <TableCell>
                              <AssignedToBadge count={q.assignments.length} total={members.length} />
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1">
                                <EditQuizQuestionDialog question={q} members={members} />
                                <DeleteQuizQuestionButton id={q.id} subcategoryId={subcategoryId} />
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </TabsContent>

        <TabsContent value="tasks">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Tasks</CardTitle>
              <AddTaskDialog subcategoryId={subcategoryId} members={members} />
            </CardHeader>
            <CardContent className="p-0">
              {!tasks || tasks.length === 0 ? (
                <p className="text-muted-foreground p-6 text-sm">No tasks added yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Title</TableHead>
                      <TableHead>Visible</TableHead>
                      <TableHead>Assigned to</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tasks.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="font-medium">{t.title}</TableCell>
                        <TableCell>
                          <VisibleBadge isPublished={t.is_published} />
                        </TableCell>
                        <TableCell>
                          <AssignedToBadge count={t.assignments.length} total={members.length} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <EditTaskDialog task={t} members={members} />
                            <DeleteTaskButton id={t.id} subcategoryId={subcategoryId} />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
