import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NewGbMeetingDialog } from "./meeting-dialogs";
import { DepartmentFilter } from "./department-filter";
import { formatGbmDate } from "./format";
import { AiSummaryToggle } from "./ai-summary-toggle";
import { DeleteGbMeetingButton } from "./delete-meeting-button";
import { isGbAiSummaryEnabled } from "@/lib/gb-meetings/data";

export default async function GbMeetingsPage({ searchParams }: { searchParams: Promise<{ department?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isOrgManager(user)) redirect("/dashboard");

  const { department } = await searchParams;
  const supabase = await createClient();

  let meetingsQuery = supabase
    .from("gbm_meetings")
    .select("*, department:departments(name), attendees:gbm_attendees(is_present)")
    .order("held_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (department) meetingsQuery = meetingsQuery.eq("department_id", department);

  const [{ data: meetings }, { data: departments }, aiSummaryEnabled] = await Promise.all([
    meetingsQuery,
    supabase.from("departments").select("id, name").eq("is_active", true).order("name"),
    isGbAiSummaryEnabled(),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">GB Meetings</h1>
          <p className="text-muted-foreground">
            Department GB Meetings: mark who attended, record their answers, and generate a report.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" nativeButton={false} render={<Link href="/gb-meetings/questions" />}>
            Edit questions
          </Button>
          <NewGbMeetingDialog departments={departments ?? []} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <DepartmentFilter departments={departments ?? []} current={department ?? null} />
        <AiSummaryToggle enabled={aiSummaryEnabled} />
      </div>

      <Card>
        <CardContent className="p-0">
          {!meetings || meetings.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No GB Meetings yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Present</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {meetings.map((m) => {
                  const present = m.attendees.filter((a) => a.is_present).length;
                  return (
                    <TableRow key={m.id}>
                      <TableCell className="whitespace-nowrap">{formatGbmDate(m.held_on)}</TableCell>
                      <TableCell>{m.department?.name ?? "—"}</TableCell>
                      <TableCell>{m.title || "—"}</TableCell>
                      <TableCell>
                        {present}/{m.attendees.length}
                      </TableCell>
                      <TableCell>
                        <Badge variant={m.status === "finalized" ? "success" : "outline"}>
                          {m.status === "finalized" ? "Report ready" : "Draft"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          {m.status === "finalized" ? (
                            <Button size="sm" nativeButton={false} render={<Link href={`/gb-meetings/${m.id}/report`} prefetch={false} />}>
                              Report
                            </Button>
                          ) : (
                            <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/gb-meetings/${m.id}`} prefetch={false} />}>
                              Continue
                            </Button>
                          )}
                          <DeleteGbMeetingButton
                            iconOnly
                            meetingId={m.id}
                            label={`${m.title || "GB Meeting"} — ${m.department?.name ?? ""}, ${formatGbmDate(m.held_on)}`}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
