"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { saveGbAttendance, syncGbAttendees } from "@/lib/actions/gb-meetings";

type Attendee = {
  id: string;
  full_name: string;
  team_label: string;
  is_present: boolean;
  absence_reason: string | null;
};

export function AttendanceForm({
  meetingId,
  attendees,
  locked,
}: {
  meetingId: string;
  attendees: Attendee[];
  locked: boolean;
}) {
  const router = useRouter();
  const [present, setPresent] = useState<Record<string, boolean>>(
    Object.fromEntries(attendees.map((a) => [a.id, a.is_present])),
  );
  const [reasons, setReasons] = useState<Record<string, string>>(
    Object.fromEntries(attendees.map((a) => [a.id, a.absence_reason ?? ""])),
  );
  const [isSaving, setIsSaving] = useState(false);

  const byTeam = useMemo(() => {
    const groups = new Map<string, Attendee[]>();
    for (const a of attendees) groups.set(a.team_label, [...(groups.get(a.team_label) ?? []), a]);
    return [...groups.entries()];
  }, [attendees]);

  const presentCount = attendees.filter((a) => present[a.id]).length;

  async function save(goToResponses: boolean) {
    setIsSaving(true);
    try {
      await saveGbAttendance({
        meeting_id: meetingId,
        entries: attendees.map((a) => ({
          attendee_id: a.id,
          is_present: !!present[a.id],
          absence_reason: present[a.id] ? "" : reasons[a.id] ?? "",
        })),
      });
      toast.success("Attendance saved");
      if (goToResponses) router.push(`/gb-meetings/${meetingId}/responses`);
      else router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save attendance");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSync() {
    setIsSaving(true);
    try {
      const added = await syncGbAttendees(meetingId);
      toast.success(added === 0 ? "Everyone is already on the list" : `Added ${added} new member(s)`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to refresh members");
    } finally {
      setIsSaving(false);
    }
  }

  if (attendees.length === 0) {
    return (
      <Card>
        <CardContent className="text-muted-foreground space-y-3 p-6 text-sm">
          <p>This department has no active Junior Managers in its teams.</p>
          {!locked && (
            <Button variant="outline" size="sm" onClick={handleSync} disabled={isSaving}>
              Check again
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          <span className="font-medium">{presentCount}</span> of {attendees.length} present
        </p>
        {!locked && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPresent(Object.fromEntries(attendees.map((a) => [a.id, true])))}
            >
              Mark all present
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPresent(Object.fromEntries(attendees.map((a) => [a.id, false])))}
            >
              Clear all
            </Button>
            <Button variant="outline" size="sm" onClick={handleSync} disabled={isSaving}>
              Add new members
            </Button>
          </div>
        )}
      </div>

      {byTeam.map(([team, members]) => (
        <Card key={team}>
          <CardHeader>
            <CardTitle className="text-base">
              {team}{" "}
              <span className="text-muted-foreground text-sm font-normal">
                ({members.filter((m) => present[m.id]).length}/{members.length})
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y p-0">
            {members.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                <label className="flex min-w-48 flex-1 items-center gap-3 text-sm">
                  <Switch
                    checked={!!present[m.id]}
                    disabled={locked}
                    onCheckedChange={(v) => setPresent((p) => ({ ...p, [m.id]: v }))}
                    aria-label={`${m.full_name} present`}
                  />
                  <span className={present[m.id] ? "font-medium" : "text-muted-foreground"}>{m.full_name}</span>
                </label>
                {!present[m.id] && (
                  <Input
                    className="h-8 max-w-72 text-sm"
                    placeholder="Reason for absence (optional)"
                    value={reasons[m.id] ?? ""}
                    maxLength={500}
                    disabled={locked}
                    onChange={(e) => setReasons((r) => ({ ...r, [m.id]: e.target.value }))}
                  />
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      ))}

      {locked ? (
        <p className="text-muted-foreground text-sm">
          The report has been generated, so attendance is locked. Use &quot;Reopen for edits&quot; to change it, or{" "}
          <Link className="text-primary hover:underline" href={`/gb-meetings/${meetingId}/report`}>
            view the report
          </Link>
          .
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => save(true)} disabled={isSaving}>
            {isSaving ? "Saving..." : "Save & enter responses"}
          </Button>
          <Button variant="outline" onClick={() => save(false)} disabled={isSaving}>
            Save
          </Button>
        </div>
      )}
    </div>
  );
}
