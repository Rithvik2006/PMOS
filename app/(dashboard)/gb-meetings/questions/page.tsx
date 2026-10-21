import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { BackLink } from "@/components/shared/back-link";
import { GBM_ANSWER_TYPE_LABELS, type GbmAnswerType } from "@/lib/validation/gb-meetings";
import { QuestionDialog, QuestionRowActions } from "./question-dialogs";

export default async function GbmQuestionsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isOrgManager(user)) redirect("/dashboard");

  const supabase = await createClient();
  const { data: questions } = await supabase.from("gbm_questions").select("*").order("question_order");
  const list = questions ?? [];
  const sections = [...new Set(list.map((q) => q.section))];

  return (
    <div className="max-w-4xl space-y-6">
      <BackLink href="/gb-meetings" label="Back to GB Meetings" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">GBM questions</h1>
          <p className="text-muted-foreground">
            New GB Meetings use the active questions below, in this order. Meetings already created keep the questions
            they were run with, so editing here never changes an existing report.
          </p>
        </div>
        <QuestionDialog sections={sections} />
      </div>

      <Card>
        <CardContent className="divide-y p-0">
          {list.length === 0 && <p className="text-muted-foreground p-6 text-sm">No questions yet.</p>}
          {list.map((q, i) => (
            <div key={q.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-muted-foreground text-xs uppercase tracking-wide">{q.section}</p>
                <p className={q.is_active ? "text-sm font-medium" : "text-muted-foreground text-sm line-through"}>{q.question_text}</p>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="outline">{GBM_ANSWER_TYPE_LABELS[q.answer_type as GbmAnswerType]}</Badge>
                  {q.answer_type === "yes_no" && q.flag_no && <Badge variant="outline">&quot;No&quot; flagged for follow-up</Badge>}
                  {!q.is_active && <Badge variant="outline">Hidden from new meetings</Badge>}
                </div>
              </div>
              <QuestionRowActions question={q} sections={sections} isFirst={i === 0} isLast={i === list.length - 1} />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
