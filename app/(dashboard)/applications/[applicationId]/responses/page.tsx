import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { canViewApplicationResponses, getSubmitterNames } from "@/lib/applications/access";
import { isApplicationOutcome, personKey } from "@/lib/applications/outcome";
import { isOrgManager } from "@/lib/auth/guards";
import { Button } from "@/components/ui/button";
import { ResponsesView, type ResponseRow } from "./responses-view";

// Google-Forms-style responses page: Summary / Question / Individual tabs.
export default async function ApplicationResponsesPage({
  params,
  searchParams,
}: {
  params: Promise<{ applicationId: string }>;
  searchParams: Promise<{ tab?: string; response?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { applicationId } = await params;
  if (!(await canViewApplicationResponses(user, applicationId))) redirect("/applications");

  const { tab, response } = await searchParams;
  const supabase = await createClient();

  const { data: application } = await supabase.from("applications").select("*").eq("id", applicationId).single();
  if (!application) notFound();

  const [{ data: sections }, { data: questions }, { data: submissions }, { data: outcomes }] = await Promise.all([
    supabase
      .from("application_sections")
      .select("id, title, description, section_order")
      .eq("application_id", applicationId)
      .order("section_order", { ascending: true }),
    supabase.from("application_questions").select("*").eq("application_id", applicationId).order("question_order", { ascending: true }),
    supabase
      .from("application_submissions")
      .select("*")
      .eq("application_id", applicationId)
      .order("submitted_at", { ascending: false }),
    supabase.from("application_submission_outcomes").select("submission_id, outcome, note").eq("application_id", applicationId),
  ]);
  const outcomeOf = new Map((outcomes ?? []).map((o) => [o.submission_id, o]));

  // Questions in form order: by section, then by position within it.
  const sectionOrder = new Map((sections ?? []).map((s) => [s.id, s.section_order]));
  const orderedQuestions = [...(questions ?? [])].sort(
    (a, b) => (sectionOrder.get(a.section_id) ?? 0) - (sectionOrder.get(b.section_id) ?? 0) || a.question_order - b.question_order,
  );

  const nameOf = await getSubmitterNames(submissions ?? []);
  const responses: ResponseRow[] = (submissions ?? []).map((s) => ({
    id: s.id,
    name: nameOf(s),
    role: s.team_member_id
      ? "Junior Manager"
      : s.user_id
        ? "Senior Manager"
        : `Shared link · ${s.respondent_email ?? ""}`,
    attempt: s.attempt_number,
    submittedAt: s.submitted_at,
    updatedAt: s.updated_at,
    answers: (s.answers ?? {}) as Record<string, unknown>,
    person: personKey(s),
    outcome: isApplicationOutcome(outcomeOf.get(s.id)?.outcome) ? (outcomeOf.get(s.id)!.outcome as ResponseRow["outcome"]) : null,
    outcomeNote: outcomeOf.get(s.id)?.note ?? null,
  }));

  const initialTab = tab === "question" || tab === "individual" ? tab : "summary";

  return (
    <div className="mx-auto max-w-3xl space-y-4">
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

      <h1 className="text-2xl font-semibold tracking-tight">{application.title}</h1>

      <ResponsesView
        applicationId={applicationId}
        applicationTitle={application.title}
        sections={(sections ?? []).map((s) => ({ id: s.id, title: s.title, description: s.description }))}
        questions={orderedQuestions}
        responses={responses}
        userId={user.id}
        canMarkOutcome={isOrgManager(user)}
        initialTab={initialTab}
        initialResponseId={response}
      />
    </div>
  );
}
