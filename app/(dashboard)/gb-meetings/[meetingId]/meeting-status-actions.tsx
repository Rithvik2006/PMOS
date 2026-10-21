"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { countGbUnanswered, finalizeGbMeeting, reopenGbMeeting } from "@/lib/actions/gb-meetings";

// "Give report" locks the meeting and opens the report; "Reopen" unlocks it
// for corrections.
export function MeetingStatusActions({ meetingId, finalized }: { meetingId: string; finalized: boolean }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleFinalize() {
    setIsPending(true);
    try {
      // Counted on the server at click time — answers autosave without
      // reloading the page, so a count rendered earlier would be stale.
      const unanswered = await countGbUnanswered(meetingId);
      if (unanswered > 0 && !window.confirm(`${unanswered} answer(s) are still empty. Generate the report anyway?`)) {
        return;
      }
      await finalizeGbMeeting(meetingId);
      toast.success("Report generated");
      router.push(`/gb-meetings/${meetingId}/report`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to generate report");
    } finally {
      setIsPending(false);
    }
  }

  async function handleReopen() {
    if (!window.confirm("Reopen this meeting to edit attendance and answers?")) return;
    setIsPending(true);
    try {
      await reopenGbMeeting(meetingId);
      toast.success("Meeting reopened");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to reopen");
    } finally {
      setIsPending(false);
    }
  }

  return finalized ? (
    <Button size="sm" variant="outline" onClick={handleReopen} disabled={isPending}>
      Reopen for edits
    </Button>
  ) : (
    <Button size="sm" onClick={handleFinalize} disabled={isPending}>
      {isPending ? "Generating..." : "Give report"}
    </Button>
  );
}
