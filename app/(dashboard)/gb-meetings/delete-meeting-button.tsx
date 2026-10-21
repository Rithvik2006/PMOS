"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteGbMeeting } from "@/lib/actions/gb-meetings";

export function DeleteGbMeetingButton({
  meetingId,
  label,
  redirectTo,
  iconOnly = false,
}: {
  meetingId: string;
  label: string; // shown in the confirmation, e.g. "QA GBM — Marketing, 21 Oct 2026"
  redirectTo?: string;
  iconOnly?: boolean;
}) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleDelete() {
    if (!window.confirm(`Delete "${label}" with its attendance, answers and report? This can't be undone.`)) return;
    setIsPending(true);
    try {
      await deleteGbMeeting(meetingId);
      toast.success("GB Meeting deleted");
      if (redirectTo) router.push(redirectTo);
      else router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete the meeting");
      setIsPending(false);
    }
  }

  return iconOnly ? (
    <Button variant="ghost" size="icon" aria-label="Delete meeting" title="Delete meeting" onClick={handleDelete} disabled={isPending}>
      <Trash2 className="size-4" />
    </Button>
  ) : (
    <Button variant="outline" size="sm" onClick={handleDelete} disabled={isPending}>
      <Trash2 className="size-4" />
      {isPending ? "Deleting..." : "Delete"}
    </Button>
  );
}
