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
import { BackLink } from "@/components/shared/back-link";
import { getEffectiveTribeLeaderIds } from "@/lib/pdp-tribes/access";
import { getEnrolledMemberContacts } from "@/lib/pdp-tribes/member-names";
import { IssueCertificateButton } from "./issue-certificate-button";
import { TaskReviewButtons } from "./task-review-buttons";
import { UnassignEnrollmentButton } from "./unassign-enrollment-button";
import { WhatsappJoinedCheckbox } from "./whatsapp-joined-checkbox";

const TASK_STATUS_VARIANT: Record<string, "success" | "warning" | "outline" | "destructive"> = {
  submitted: "warning",
  approved: "success",
  rejected: "destructive",
};

const TASK_STATUS_LABEL: Record<string, string> = {
  submitted: "Submitted",
  approved: "Approved",
  rejected: "Needs rework",
};

const PDP_TRIBE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

const STATUS_VARIANT: Record<string, "success" | "warning" | "outline" | "destructive"> = {
  in_progress: "warning",
  quiz_passed: "outline",
  certified: "success",
  withdrawn: "destructive",
};

const STATUS_LABEL: Record<string, string> = {
  in_progress: "In progress",
  quiz_passed: "Quizzes passed",
  certified: "Certified",
  withdrawn: "Withdrawn",
};

export default async function PdpSubcategoryProgressPage({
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

  const { data: enrollments } = await supabase
    .from("pdp_enrollments")
    .select("*")
    .eq("subcategory_id", subcategoryId)
    .order("claimed_at");

  // Name/phone via the service role: a tribe responsible's own RLS only
  // covers JMs on their team, but anyone in the tribe can be enrolled.
  const memberContacts = await getEnrolledMemberContacts((enrollments ?? []).map((e) => e.team_member_id));
  const teamMemberIdByEnrollment = new Map((enrollments ?? []).map((e) => [e.id, e.team_member_id]));
  const nameForEnrollment = (enrollmentId: string) =>
    memberContacts.get(teamMemberIdByEnrollment.get(enrollmentId) ?? "")?.full_name;

  const enrollmentIds = (enrollments ?? []).map((e) => e.id);
  const [{ data: checkins }, { data: quizAttempts }, { data: tasks }, { data: taskSubmissions }, { data: quizzes }] = await Promise.all([
    enrollmentIds.length > 0
      ? supabase
          .from("pdp_checkin_submissions")
          .select("enrollment_id, submitted_at")
          .in("enrollment_id", enrollmentIds)
          .order("submitted_at", { ascending: false })
      : Promise.resolve({ data: [] as { enrollment_id: string; submitted_at: string }[] }),
    enrollmentIds.length > 0
      ? supabase
          .from("pdp_quiz_attempts")
          .select("enrollment_id, quiz_id, attempt_number, score, max_score, passed, submitted_at")
          .in("enrollment_id", enrollmentIds)
          .order("attempt_number", { ascending: false })
      : Promise.resolve({ data: [] as { enrollment_id: string; quiz_id: string; attempt_number: number; score: number; max_score: number; passed: boolean; submitted_at: string }[] }),
    supabase
      .from("pdp_tasks")
      .select("id, is_published, assignments:pdp_task_assignments(team_member_id)")
      .eq("subcategory_id", subcategoryId)
      .eq("is_published", true),
    enrollmentIds.length > 0
      ? supabase
          .from("pdp_task_submissions")
          .select(
            "id, task_id, enrollment_id, status, note, submitted_at, task:pdp_tasks(title)",
          )
          .in("enrollment_id", enrollmentIds)
          .order("submitted_at", { ascending: false })
      : Promise.resolve({
          data: [] as {
            id: string;
            task_id: string;
            enrollment_id: string;
            status: string;
            note: string | null;
            submitted_at: string;
            task: { title: string } | null;
          }[],
        }),
    supabase.from("pdp_quizzes").select("id, title").eq("subcategory_id", subcategoryId).order("quiz_order"),
  ]);

  type QuizAttemptRow = {
    enrollment_id: string;
    quiz_id: string;
    attempt_number: number;
    score: number;
    max_score: number;
    passed: boolean;
    submitted_at: string;
  };

  const checkinsByEnrollment = new Map<string, { submitted_at: string }[]>();
  for (const c of checkins ?? []) {
    checkinsByEnrollment.set(c.enrollment_id, [...(checkinsByEnrollment.get(c.enrollment_id) ?? []), c]);
  }
  // Per enrollment, per quiz: the passing attempt if there is one, else the
  // latest (attempts arrive newest first).
  const attemptByEnrollmentQuiz = new Map<string, QuizAttemptRow>();
  for (const a of (quizAttempts ?? []) as QuizAttemptRow[]) {
    const key = `${a.enrollment_id}:${a.quiz_id}`;
    const current = attemptByEnrollmentQuiz.get(key);
    if (!current || (a.passed && !current.passed)) attemptByEnrollmentQuiz.set(key, a);
  }

  // Per-JM assigned-task count follows the same "empty assignments = everyone"
  // targeting rule used on the JM-facing side.
  function assignedTaskIdsFor(teamMemberId: string) {
    return (tasks ?? [])
      .filter((t) => t.assignments.length === 0 || t.assignments.some((a) => a.team_member_id === teamMemberId))
      .map((t) => t.id);
  }
  const approvedTaskCountByEnrollment = new Map<string, number>();
  for (const s of taskSubmissions ?? []) {
    if (s.status !== "approved") continue;
    approvedTaskCountByEnrollment.set(s.enrollment_id, (approvedTaskCountByEnrollment.get(s.enrollment_id) ?? 0) + 1);
  }

  return (
    <div className="space-y-6">
      <div>
        <BackLink href={`/pdp-tribes/console/${categoryId}`} label="Back to subcategories" />
        <h1 className="text-2xl font-semibold tracking-tight">{subcategory.title} — Progress</h1>
        <p className="text-muted-foreground">
          {enrollments?.length ?? 0} enrolled · {subcategory.slots} slots
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Junior Managers</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {!enrollments || enrollments.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No one has enrolled yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Junior Manager</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>In WhatsApp group</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Check-ins</TableHead>
                  <TableHead>Quizzes</TableHead>
                  <TableHead>Tasks</TableHead>
                  <TableHead>Certificate</TableHead>
                  {canManage && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {enrollments.map((e) => {
                  const checkinCount = checkinsByEnrollment.get(e.id)?.length ?? 0;
                  const assignedTaskCount = assignedTaskIdsFor(e.team_member_id).length;
                  const approvedTaskCount = approvedTaskCountByEnrollment.get(e.id) ?? 0;
                  const contact = memberContacts.get(e.team_member_id);
                  return (
                    <TableRow key={e.id}>
                      <TableCell className="font-medium">{contact?.full_name ?? "—"}</TableCell>
                      <TableCell>
                        {contact?.phone ? (
                          <a href={`tel:${contact.phone}`} className="text-primary whitespace-nowrap hover:underline">
                            {contact.phone}
                          </a>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>
                        <WhatsappJoinedCheckbox
                          enrollmentId={e.id}
                          initialJoined={e.whatsapp_group_joined}
                          jmName={contact?.full_name ?? "This Junior Manager"}
                        />
                      </TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANT[e.status]}>{STATUS_LABEL[e.status] ?? e.status}</Badge>
                      </TableCell>
                      <TableCell>{checkinCount}</TableCell>
                      <TableCell>
                        {(quizzes ?? []).length === 0 ? (
                          "—"
                        ) : (
                          <ul className="space-y-0.5 text-xs">
                            {(quizzes ?? []).map((quiz) => {
                              const attempt = attemptByEnrollmentQuiz.get(`${e.id}:${quiz.id}`);
                              return (
                                <li key={quiz.id} className="whitespace-nowrap">
                                  <span className="font-medium">{quiz.title}:</span>{" "}
                                  {attempt
                                    ? `#${attempt.attempt_number} · ${attempt.score}/${attempt.max_score} · ${attempt.passed ? "Passed" : "Failed"}`
                                    : "Not taken"}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </TableCell>
                      <TableCell>{assignedTaskCount > 0 ? `${approvedTaskCount}/${assignedTaskCount} approved` : "—"}</TableCell>
                      <TableCell>
                        {e.certificate_url ? (
                          <a href={e.certificate_url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                            Download
                          </a>
                        ) : e.status === "withdrawn" ? (
                          "—"
                        ) : (
                          <IssueCertificateButton enrollmentId={e.id} />
                        )}
                      </TableCell>
                      {canManage && (
                        <TableCell className="text-right">
                          {e.status !== "withdrawn" && (
                            <UnassignEnrollmentButton enrollmentId={e.id} jmName={contact?.full_name ?? "this Junior Manager"} />
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Task submissions</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {!taskSubmissions || taskSubmissions.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No task submissions yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Junior Manager</TableHead>
                  <TableHead>Task</TableHead>
                  <TableHead>Note</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {taskSubmissions.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{nameForEnrollment(s.enrollment_id) ?? "—"}</TableCell>
                    <TableCell>{s.task?.title ?? "—"}</TableCell>
                    <TableCell className="max-w-xs truncate">{s.note ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant={TASK_STATUS_VARIANT[s.status]}>{TASK_STATUS_LABEL[s.status] ?? s.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {s.status === "submitted" ? <TaskReviewButtons submissionId={s.id} /> : null}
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
