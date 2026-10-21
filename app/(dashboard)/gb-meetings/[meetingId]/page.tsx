import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { loadGbMeeting } from "@/lib/gb-meetings/data";
import { MeetingHeader } from "./meeting-header";
import { AttendanceForm } from "./attendance-form";

export default async function GbMeetingAttendancePage({ params }: { params: Promise<{ meetingId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isOrgManager(user)) redirect("/dashboard");

  const { meetingId } = await params;
  const data = await loadGbMeeting(meetingId);
  if (!data) notFound();

  return (
    <div className="max-w-4xl space-y-6">
      <MeetingHeader data={data} step="attendance" />
      <AttendanceForm
        meetingId={meetingId}
        locked={data.meeting.status === "finalized"}
        attendees={data.attendees.map((a) => ({
          id: a.id,
          full_name: a.full_name,
          team_label: a.team_label,
          is_present: a.is_present,
          absence_reason: a.absence_reason,
        }))}
      />
    </div>
  );
}
