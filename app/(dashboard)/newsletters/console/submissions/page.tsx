import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SUBMISSION_TYPE_LABEL, SUBMISSION_TYPES } from "@/lib/validation/newsletter-submission";
import { SubmissionList, type SubmissionRow } from "../../submission-list";

const NEWSLETTER_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

export default async function NewsletterSubmissionsConsolePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!NEWSLETTER_MANAGER_ROLES.includes(user.role)) redirect("/dashboard");

  const supabase = await createClient();
  const { data } = await supabase
    .from("newsletter_submissions")
    .select("*, department:departments(name), author:users!newsletter_submissions_created_by_fkey(full_name)")
    .order("created_at", { ascending: false });
  const submissions = (data ?? []) as SubmissionRow[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Newsletter submissions</h1>
        <p className="text-muted-foreground">
          Content sent in by VPs, Senior Managers and Junior Managers.{" "}
          <Link href="/newsletters/console" className="underline">
            Back to newsletters
          </Link>
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Submissions</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="all">
            <TabsList>
              <TabsTrigger value="all">All ({submissions.length})</TabsTrigger>
              {SUBMISSION_TYPES.map((t) => (
                <TabsTrigger key={t} value={t}>
                  {SUBMISSION_TYPE_LABEL[t]} ({submissions.filter((s) => s.submission_type === t).length})
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="all" className="pt-4">
              <SubmissionList submissions={submissions} showAuthor canDeleteAll />
            </TabsContent>
            {SUBMISSION_TYPES.map((t) => (
              <TabsContent key={t} value={t} className="pt-4">
                <SubmissionList
                  submissions={submissions.filter((s) => s.submission_type === t)}
                  showAuthor
                  canDeleteAll
                />
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
