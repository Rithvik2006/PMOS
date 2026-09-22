import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { AddResourceDialog, DeleteResourceButton } from "./resource-dialogs";
import { AddCheckinQuestionDialog, EditCheckinQuestionDialog, DeleteCheckinQuestionButton } from "./checkin-question-dialogs";
import { AddQuizQuestionDialog, EditQuizQuestionDialog, DeleteQuizQuestionButton } from "./quiz-question-dialogs";
import { PDP_QUIZ_QUESTION_TYPE_LABELS, type PdpQuizQuestionType } from "@/lib/validation/pdp-tribes";

const PDP_TRIBE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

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

  const [{ data: resources }, { data: checkinQuestions }, { data: quizQuestions }] = await Promise.all([
    supabase.from("pdp_resources").select("*").eq("subcategory_id", subcategoryId).order("display_order"),
    supabase.from("pdp_checkin_questions").select("*").eq("subcategory_id", subcategoryId).order("question_order"),
    supabase.from("pdp_quiz_questions").select("*").eq("subcategory_id", subcategoryId).order("question_order"),
  ]);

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
          <TabsTrigger value="quiz">Quiz</TabsTrigger>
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
                      <TableHead>File</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {resources.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">{r.title}</TableCell>
                        <TableCell>
                          <FileLink path={r.file_key} label="Open file" resolveUrl={getPdpResourceFileUrl} />
                        </TableCell>
                        <TableCell className="text-right">
                          <DeleteResourceButton id={r.id} subcategoryId={subcategoryId} fileKey={r.file_key} title={r.title} />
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
              <AddCheckinQuestionDialog subcategoryId={subcategoryId} />
            </CardHeader>
            <CardContent className="p-0">
              {!checkinQuestions || checkinQuestions.length === 0 ? (
                <p className="text-muted-foreground p-6 text-sm">No check-in questions added yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Question</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {checkinQuestions.map((q) => (
                      <TableRow key={q.id}>
                        <TableCell className="font-medium">{q.question_text}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <EditCheckinQuestionDialog question={q} />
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

        <TabsContent value="quiz">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Quiz questions</CardTitle>
              <AddQuizQuestionDialog subcategoryId={subcategoryId} />
            </CardHeader>
            <CardContent className="p-0">
              {!quizQuestions || quizQuestions.length === 0 ? (
                <p className="text-muted-foreground p-6 text-sm">No quiz questions added yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Question</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Points</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {quizQuestions.map((q) => (
                      <TableRow key={q.id}>
                        <TableCell className="font-medium">{q.question_text}</TableCell>
                        <TableCell>{PDP_QUIZ_QUESTION_TYPE_LABELS[q.question_type as PdpQuizQuestionType]}</TableCell>
                        <TableCell>{q.points}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <EditQuizQuestionDialog question={q} />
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
        </TabsContent>
      </Tabs>
    </div>
  );
}
