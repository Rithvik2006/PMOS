import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { loadGbMeeting } from "@/lib/gb-meetings/data";
import { Card, CardContent } from "@/components/ui/card";
import { MeetingHeader } from "../meeting-header";
import { ResponsesEntry } from "./responses-entry";
import type { GbmAnswerType } from "@/lib/validation/gb-meetings";

export default async function GbMeetingResponsesPage({ params }: { params: Promise<{ meetingId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isOrgManager(user)) redirect("/dashboard");

  const { meetingId } = await params;
  const data = await loadGbMeeting(meetingId);
  if (!data) notFound();

  const present = data.attendees.filter((a) => a.is_present);
  const presentIds = new Set(present.map((a) => a.id));

  return (
    <div className="max-w-5xl space-y-6">
      <MeetingHeader data={data} step="responses" />
      {present.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground p-6 text-sm">
            No one is marked present yet.{" "}
            <Link className="text-primary hover:underline" href={`/gb-meetings/${meetingId}`}>
              Mark attendance first
            </Link>
            .
          </CardContent>
        </Card>
      ) : (
        <ResponsesEntry
          meetingId={meetingId}
          locked={data.meeting.status === "finalized"}
          questions={data.questions.map((q) => ({
            id: q.id,
            section: q.section,
            text: q.question_text,
            type: q.answer_type as GbmAnswerType,
          }))}
          attendees={present.map((a) => ({ id: a.id, name: a.full_name, team: a.team_label }))}
          responses={data.responses
            .filter((r) => presentIds.has(r.attendee_id))
            .map((r) => ({
              attendee_id: r.attendee_id,
              meeting_question_id: r.meeting_question_id,
              rating: r.rating,
              yes_no: r.yes_no,
              text_answer: r.text_answer,
              remarks: r.remarks,
            }))}
        />
      )}
    </div>
  );
}
