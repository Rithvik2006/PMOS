import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SUBMITTER_TYPES, SUBMISSION_TYPE_LABEL, type SubmissionType } from "@/lib/validation/newsletter-submission";
import { SubmissionForms } from "./submission-forms";
import { SubmissionList } from "../submission-list";

export default async function NewsletterSubmitPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const allowed = SUBMITTER_TYPES[user.role];
  if (!allowed) redirect("/dashboard");

  const supabase = await createClient();
  const { data: mine } = await supabase
    .from("newsletter_submissions")
    .select("*, department:departments(name)")
    .eq("created_by", user.id)
    .order("created_at", { ascending: false });

  const departments = user.role === "vice_president" ? user.departments : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Newsletter submissions</h1>
        <p className="text-muted-foreground">
          Send in content for an upcoming newsletter. You can submit:{" "}
          {allowed.map((t: SubmissionType) => SUBMISSION_TYPE_LABEL[t]).join(", ")}.
        </p>
      </div>

      <SubmissionForms userId={user.id} allowed={allowed} departments={departments} />

      <Card>
        <CardHeader>
          <CardTitle>Your submissions</CardTitle>
        </CardHeader>
        <CardContent>
          <SubmissionList submissions={mine ?? []} canDeleteAll />
        </CardContent>
      </Card>
    </div>
  );
}
