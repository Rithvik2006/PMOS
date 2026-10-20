import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { isInApplicationAudience } from "@/lib/applications/access";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApplicationResources } from "../../application-resources";
import { QuestionRenderer } from "../../question-renderer";
import { FillForm } from "./fill-form";
import { formatIST } from "@/lib/date";
import type { Tables } from "@/lib/types/database.types";

export default async function ApplicationFillPage({
  params,
}: {
  params: Promise<{ applicationId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "senior_manager" && user.role !== "junior_manager") redirect("/applications");

  const { applicationId } = await params;
  // Shared responses make a form readable, not fillable.
  if (!(await isInApplicationAudience(applicationId))) notFound();
  const supabase = await createClient();

  const { data: applicationRow } = await supabase.from("applications").select("*").eq("id", applicationId).single();
  if (!applicationRow) notFound();
  const application = applicationRow;

  const [{ data: sections }, { data: questions }, { data: resources }] = await Promise.all([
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
    supabase.from("application_resources").select("*").eq("application_id", applicationId).order("created_at"),
  ]);

  const questionsBySection: Record<string, Tables<"application_questions">[]> = {};
  for (const q of questions ?? []) {
    questionsBySection[q.section_id] = [...(questionsBySection[q.section_id] ?? []), q];
  }

  const submissionsQuery = supabase
    .from("application_submissions")
    .select("*")
    .eq("application_id", applicationId)
    .order("attempt_number", { ascending: false })
    .limit(1);
  const { data: mySubmissions } =
    user.role === "junior_manager"
      ? await submissionsQuery.eq("team_member_id", user.team_member_id ?? "")
      : await submissionsQuery.eq("user_id", user.id);
  const latest = mySubmissions?.[0] ?? null;

  const now = Date.now();
  const isOpen = now >= new Date(application.start_at).getTime() && now <= new Date(application.end_at).getTime();

  function Header() {
    return (
      <>
        <div>
          <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/applications" />}>
            <ArrowLeft className="size-4" />
            Back to Applications
          </Button>
        </div>
        {application.header_image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={application.header_image_url} alt="" className="aspect-[4/1] w-full rounded-lg border object-cover" />
        )}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{application.title}</h1>
          {application.description && <p className="text-muted-foreground">{application.description}</p>}
          <p className="text-muted-foreground text-sm">
            {formatIST(application.start_at)} — {formatIST(application.end_at)}
          </p>
        </div>
        <ApplicationResources applicationId={applicationId} resources={resources ?? []} canManage={false} />
      </>
    );
  }

  if (!application.is_published || !isOpen) {
    return (
      <div className="max-w-2xl space-y-6">
        <Header />
        <Card>
          <CardContent className="text-muted-foreground p-6 text-sm">
            {!application.is_published
              ? "This application isn't open yet."
              : now < new Date(application.start_at).getTime()
                ? `This application opens at ${formatIST(application.start_at)}.`
                : `This application closed at ${formatIST(application.end_at)}.`}
          </CardContent>
        </Card>
      </div>
    );
  }

  const canSubmitNew =
    !latest ||
    application.allow_multiple_submissions ||
    application.allow_edit_after_submit;

  if (latest && !application.allow_multiple_submissions && !application.allow_edit_after_submit) {
    // Already submitted, no edits and no resubmission allowed — read-only view.
    return (
      <div className="max-w-2xl space-y-6">
        <Header />
        <Card>
          <CardHeader>
            <CardTitle>Your response</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <p className="text-muted-foreground text-sm">
              You've already submitted this application and it can't be changed.
            </p>
            {(sections ?? [])
              .sort((a, b) => a.section_order - b.section_order)
              .map((s) => (
                <div key={s.id} className="space-y-4">
                  <h3 className="text-sm font-semibold">{s.title}</h3>
                  {(questionsBySection[s.id] ?? []).map((q) => (
                    <QuestionRenderer
                      key={q.id}
                      question={q}
                      value={(latest.answers as Record<string, unknown>)?.[q.id]}
                      applicationId={applicationId}
                      userId={user.id}
                      readOnly
                    />
                  ))}
                </div>
              ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (
    latest &&
    application.allow_multiple_submissions &&
    application.max_submissions_per_person !== null &&
    latest.attempt_number >= application.max_submissions_per_person
  ) {
    return (
      <div className="max-w-2xl space-y-6">
        <Header />
        <Card>
          <CardContent className="text-muted-foreground p-6 text-sm">
            You've reached the maximum of {application.max_submissions_per_person} submission(s) for this
            application.
          </CardContent>
        </Card>
      </div>
    );
  }

  // Editing an existing (not-yet-final) submission in place.
  const isEditingExisting = !!latest && !application.allow_multiple_submissions && application.allow_edit_after_submit;

  if (!canSubmitNew) return null;

  return (
    <div className="max-w-2xl space-y-6">
      <Header />
      {isEditingExisting && (
        <p className="text-muted-foreground text-sm">
          You've already submitted — editing below updates your existing response.{" "}
          <span className="inline-flex items-center gap-1">
            Last updated {formatIST(latest!.updated_at)} <ExternalLink className="size-3" />
          </span>
        </p>
      )}
      <FillForm
        applicationId={applicationId}
        userId={user.id}
        sections={sections ?? []}
        questionsBySection={questionsBySection}
        existingSubmissionId={isEditingExisting ? latest!.id : null}
        initialAnswers={isEditingExisting ? ((latest!.answers as Record<string, unknown>) ?? {}) : {}}
      />
    </div>
  );
}
