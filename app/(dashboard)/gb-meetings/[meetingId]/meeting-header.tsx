import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { BackLink } from "@/components/shared/back-link";
import { cn } from "@/lib/utils";
import { formatGbmDate } from "../format";
import { EditGbMeetingDialog } from "../meeting-dialogs";
import { MeetingStatusActions } from "./meeting-status-actions";
import { DeleteGbMeetingButton } from "../delete-meeting-button";
import type { GbmMeetingData } from "@/lib/gb-meetings/data";

const STEPS = [
  { key: "attendance", label: "1. Attendance", href: "" },
  { key: "responses", label: "2. Responses", href: "/responses" },
  { key: "report", label: "3. Report", href: "/report" },
] as const;

export function MeetingHeader({
  data,
  step,
}: {
  data: GbmMeetingData;
  step: (typeof STEPS)[number]["key"];
}) {
  const { meeting } = data;
  const finalized = meeting.status === "finalized";
  return (
    <div className="space-y-4 print:hidden">
      <BackLink href="/gb-meetings" label="Back to GB Meetings" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {meeting.title || "GB Meeting"} — {data.departmentName}
          </h1>
          <p className="text-muted-foreground flex items-center gap-2">
            {formatGbmDate(meeting.held_on)}
            <Badge variant={finalized ? "success" : "outline"}>{finalized ? "Report ready" : "Draft"}</Badge>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <EditGbMeetingDialog meetingId={meeting.id} heldOn={meeting.held_on} title={meeting.title} notes={meeting.notes} />
          <MeetingStatusActions meetingId={meeting.id} finalized={finalized} />
          <DeleteGbMeetingButton
            meetingId={meeting.id}
            label={`${meeting.title || "GB Meeting"} — ${data.departmentName}, ${formatGbmDate(meeting.held_on)}`}
            redirectTo="/gb-meetings"
          />
        </div>
      </div>
      <nav className="flex gap-1 border-b">
        {STEPS.map((s) => (
          <Link
            key={s.key}
            href={`/gb-meetings/${meeting.id}${s.href}`}
            prefetch={false}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm transition-colors",
              s.key === step
                ? "border-primary text-primary font-medium"
                : "text-muted-foreground hover:text-foreground border-transparent",
            )}
          >
            {s.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
