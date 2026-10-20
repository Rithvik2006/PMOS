import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { canViewApplicationResponses, getSubmitterNames } from "@/lib/applications/access";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusPieChart } from "@/components/shared/status-pie-chart";
import { ResponsesFilter } from "./responses-filter";
import { formatIST } from "@/lib/date";
import { QUESTION_TYPES_WITH_OPTIONS } from "@/lib/validation/applications";

const CHART_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

export default async function ApplicationResponsesPage({
  params,
  searchParams,
}: {
  params: Promise<{ applicationId: string }>;
  searchParams: Promise<{ question?: string; value?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { applicationId } = await params;
  if (!(await canViewApplicationResponses(user, applicationId))) redirect("/applications");

  const { question: filterQuestionId, value: filterValue } = await searchParams;
  const supabase = await createClient();

  const { data: application } = await supabase.from("applications").select("*").eq("id", applicationId).single();
  if (!application) notFound();

  const { data: questions } = await supabase
    .from("application_questions")
    .select("*")
    .eq("application_id", applicationId)
    .order("question_order", { ascending: true });

  const { data: submissions } = await supabase
    .from("application_submissions")
    .select("*")
    .eq("application_id", applicationId)
    .order("submitted_at", { ascending: false });

  const nameOf = await getSubmitterNames(submissions ?? []);

  const filteredSubmissions = (submissions ?? []).filter((s) => {
    if (!filterQuestionId) return true;
    const answers = s.answers as Record<string, unknown>;
    const v = answers[filterQuestionId];
    if (!filterValue) return v !== undefined && v !== null && v !== "";
    if (Array.isArray(v)) return v.includes(filterValue);
    return String(v) === filterValue;
  });

  const chartQuestions = (questions ?? []).filter(
    (q) => QUESTION_TYPES_WITH_OPTIONS.has(q.question_type) || q.question_type === "rating",
  );
  const selectedChartQuestion = chartQuestions.find((q) => q.id === filterQuestionId) ?? chartQuestions[0];
  let chartData: { name: string; value: number; color: string }[] = [];
  if (selectedChartQuestion) {
    const counts = new Map<string, number>();
    for (const s of submissions ?? []) {
      const answers = s.answers as Record<string, unknown>;
      const v = answers[selectedChartQuestion.id];
      const values = Array.isArray(v) ? v : v !== undefined && v !== null && v !== "" ? [v] : [];
      for (const val of values) counts.set(String(val), (counts.get(String(val)) ?? 0) + 1);
    }
    chartData = [...counts.entries()].map(([name, value], i) => ({
      name,
      value,
      color: CHART_COLORS[i % CHART_COLORS.length],
    }));
  }

  return (
    <div className="max-w-4xl space-y-6">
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
        <p className="text-muted-foreground">{(submissions ?? []).length} response(s)</p>
      </div>

      {chartQuestions.length > 0 && selectedChartQuestion && (
        <Card>
          <CardHeader>
            <CardTitle>{selectedChartQuestion.question_text}</CardTitle>
          </CardHeader>
          <CardContent>
            <StatusPieChart data={chartData} />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Filter by question</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsesFilter
            applicationId={applicationId}
            questions={(questions ?? []).map((q) => ({
              id: q.id,
              question_text: q.question_text,
              options: Array.isArray(q.options) ? (q.options as string[]) : [],
            }))}
            currentQuestionId={filterQuestionId}
            currentValue={filterValue}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {filteredSubmissions.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No responses yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Attempt</TableHead>
                  <TableHead>Submitted</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSubmissions.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{nameOf(s)}</TableCell>
                    <TableCell>{s.team_member_id ? "Junior Manager" : "Senior Manager"}</TableCell>
                    <TableCell>{s.attempt_number}</TableCell>
                    <TableCell>{formatIST(s.submitted_at)}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        nativeButton={false}
                        render={<Link href={`/applications/${applicationId}/responses/${s.id}`} prefetch={false} />}
                      >
                        View
                      </Button>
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
