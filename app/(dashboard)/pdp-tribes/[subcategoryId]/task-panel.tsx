"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { submitPdpTask } from "@/lib/actions/pdp-tribes";
import type { Tables } from "@/lib/types/database.types";

const STATUS_VARIANT: Record<string, "success" | "warning" | "outline" | "destructive"> = {
  submitted: "warning",
  approved: "success",
  rejected: "destructive",
};

const STATUS_LABEL: Record<string, string> = {
  submitted: "Submitted — awaiting review",
  approved: "Approved",
  rejected: "Needs rework",
};

export function TaskPanel({
  enrollmentId,
  tasks,
  submissionsByTaskId,
}: {
  enrollmentId: string;
  tasks: Tables<"pdp_tasks">[];
  submissionsByTaskId: Map<string, Tables<"pdp_task_submissions">>;
}) {
  const router = useRouter();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [submittingTaskId, setSubmittingTaskId] = useState<string | null>(null);

  async function handleSubmit(taskId: string) {
    setSubmittingTaskId(taskId);
    try {
      await submitPdpTask(enrollmentId, taskId, { note: notes[taskId] ?? "" });
      toast.success("Task submitted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to submit task");
    } finally {
      setSubmittingTaskId(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tasks</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {tasks.length === 0 ? (
          <p className="text-muted-foreground text-sm">No tasks assigned yet.</p>
        ) : (
          tasks.map((t) => {
            const submission = submissionsByTaskId.get(t.id);
            const canResubmit = !submission || submission.status === "rejected";
            return (
              <div key={t.id} className="space-y-2 rounded-md border p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium">{t.title}</p>
                  {submission && (
                    <Badge variant={STATUS_VARIANT[submission.status]}>{STATUS_LABEL[submission.status] ?? submission.status}</Badge>
                  )}
                </div>
                {t.description && <p className="text-muted-foreground text-sm">{t.description}</p>}
                {submission?.review_note && (
                  <p className="text-sm">
                    <span className="font-medium">Reviewer note:</span> {submission.review_note}
                  </p>
                )}
                {canResubmit && (
                  <div className="space-y-2">
                    <Textarea
                      rows={2}
                      placeholder="Optional note for the reviewer"
                      defaultValue={submission?.note ?? ""}
                      onChange={(e) => setNotes({ ...notes, [t.id]: e.target.value })}
                    />
                    <Button size="sm" onClick={() => handleSubmit(t.id)} disabled={submittingTaskId === t.id}>
                      {submittingTaskId === t.id ? "Submitting..." : submission ? "Resubmit" : "Submit"}
                    </Button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
