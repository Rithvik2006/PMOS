import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { isOrgManager } from "@/lib/auth/guards";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApplicationResources } from "../../application-resources";
import { SectionDialog, RemoveSectionButton, QuestionDialog, RemoveQuestionButton } from "../builder-dialogs";
import { APPLICATION_QUESTION_TYPE_LABELS } from "@/lib/validation/applications";

export default async function ApplicationBuildPage({
  params,
}: {
  params: Promise<{ applicationId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isOrgManager(user)) redirect("/applications");

  const { applicationId } = await params;
  const supabase = await createClient();

  const { data: application } = await supabase.from("applications").select("*").eq("id", applicationId).single();
  if (!application) notFound();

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

  const sectionList = sections ?? [];
  const sectionOptions = sectionList.map((s) => ({ id: s.id, title: s.title }));
  const questionsBySection = new Map<string, typeof questions>();
  for (const q of questions ?? []) {
    questionsBySection.set(q.section_id, [...(questionsBySection.get(q.section_id) ?? []), q]);
  }
  const nextSectionOrder = sectionList.length;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/applications" />}>
          <ArrowLeft className="size-4" />
          Back to Applications
        </Button>
      </div>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{application.title}</h1>
        <p className="text-muted-foreground">Build the sections and questions for this application</p>
      </div>

      {sectionList.map((section) => {
        const sectionQuestions = questionsBySection.get(section.id) ?? [];
        const nextQuestionOrder = sectionQuestions.length;
        return (
          <Card key={section.id}>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>{section.title}</CardTitle>
                {section.description && <p className="text-muted-foreground mt-1 text-sm">{section.description}</p>}
              </div>
              <div className="flex items-center gap-1">
                <SectionDialog
                  applicationId={applicationId}
                  nextOrder={nextSectionOrder}
                  section={section}
                  otherSections={sectionOptions.filter((s) => s.id !== section.id)}
                  trigger={
                    <Button variant="ghost" size="sm">
                      Edit
                    </Button>
                  }
                />
                {sectionList.length > 1 && <RemoveSectionButton id={section.id} applicationId={applicationId} />}
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {sectionQuestions.length === 0 ? (
                <p className="text-muted-foreground text-sm">No questions in this section yet.</p>
              ) : (
                sectionQuestions.map((q) => (
                  <div key={q.id} className="flex items-start justify-between gap-4 rounded-md border p-3">
                    <div className="space-y-1">
                      <p className="text-sm font-medium">
                        {q.question_text}
                        {q.is_required && <span className="text-destructive"> *</span>}
                      </p>
                      {q.help_text && <p className="text-muted-foreground text-xs">{q.help_text}</p>}
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{APPLICATION_QUESTION_TYPE_LABELS[q.question_type]}</Badge>
                        {q.branching && <Badge variant="secondary">Has branching</Badge>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <QuestionDialog
                        applicationId={applicationId}
                        sectionId={section.id}
                        nextOrder={nextQuestionOrder}
                        sections={sectionOptions}
                        question={q}
                        trigger={
                          <Button variant="ghost" size="sm">
                            Edit
                          </Button>
                        }
                      />
                      <RemoveQuestionButton id={q.id} applicationId={applicationId} />
                    </div>
                  </div>
                ))
              )}
              <QuestionDialog
                applicationId={applicationId}
                sectionId={section.id}
                nextOrder={nextQuestionOrder}
                sections={sectionOptions}
                trigger={
                  <Button variant="outline" size="sm">
                    Add question
                  </Button>
                }
              />
            </CardContent>
          </Card>
        );
      })}

      <SectionDialog
        applicationId={applicationId}
        nextOrder={nextSectionOrder}
        otherSections={sectionOptions}
        trigger={<Button variant="outline">Add section</Button>}
      />

      <ApplicationResources applicationId={applicationId} resources={resources ?? []} canManage />
    </div>
  );
}
