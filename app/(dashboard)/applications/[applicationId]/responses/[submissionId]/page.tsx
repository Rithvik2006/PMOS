import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { canViewApplicationResponses, getSubmitterNames } from "@/lib/applications/access";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { QuestionRenderer } from "../../../question-renderer";
import { formatIST } from "@/lib/date";

export default async function ResponseDetailPage({
  params,
}: {
  params: Promise<{ applicationId: string; submissionId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { applicationId, submissionId } = await params;
  if (!(await canViewApplicationResponses(user, applicationId))) redirect("/applications");

  const supabase = await createClient();

  const { data: submission } = await supabase
    .from("application_submissions")
    .select("*")
    .eq("id", submissionId)
    .eq("application_id", applicationId)
    .single();
  if (!submission) notFound();

  const [{ data: sections }, { data: questions }] = await Promise.all([
    supabase
      .from("application_sections")
      .select("*")
      .eq("application_id", applicationId)
      .order("section_order", { ascending: true }),
    supabase
      .from("application_questions")
      .select("*")
      .eq("application_id", applicationId)
      .order("question_order", { ascending: true }),
  ]);

  const questionsBySection = new Map<string, typeof questions>();
  for (const q of questions ?? []) {
    questionsBySection.set(q.section_id, [...(questionsBySection.get(q.section_id) ?? []), q]);
  }
  const answers = submission.answers as Record<string, unknown>;
  const subjectName = (await getSubmitterNames([submission]))(submission);

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href={`/applications/${applicationId}/responses`} />}
        >
          <ArrowLeft className="size-4" />
          Back to Responses
        </Button>
      </div>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{subjectName}</h1>
        <p className="text-muted-foreground text-sm">
          {!submission.user_id && !submission.team_member_id && `Shared link · ${submission.respondent_email ?? ""} · `}
          Attempt {submission.attempt_number} · Submitted {formatIST(submission.submitted_at)}
          {submission.updated_at !== submission.submitted_at && ` · Updated ${formatIST(submission.updated_at)}`}
        </p>
      </div>

      {(sections ?? []).map((s) => (
        <Card key={s.id}>
          <CardHeader>
            <CardTitle>{s.title}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {(questionsBySection.get(s.id) ?? []).map((q) => (
              <QuestionRenderer
                key={q.id}
                question={q}
                value={answers[q.id]}
                applicationId={applicationId}
                userId={user.id}
                readOnly
              />
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
