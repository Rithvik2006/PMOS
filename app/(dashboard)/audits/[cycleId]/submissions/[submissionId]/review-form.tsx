"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { reviewAuditSubmission } from "@/lib/actions/audit-review";
import type { Tables } from "@/lib/types/database.types";

// Marks the initial pass/fail status for one submission. Releasing that
// result to the Team Leader (with a correction window) happens in bulk for
// the whole cycle from the cycle page, not per submission.
export function ReviewForm({
  submissionId,
  existingResult,
}: {
  submissionId: string;
  existingResult: Tables<"audit_results"> | null;
}) {
  const router = useRouter();
  const [remarks, setRemarks] = useState(existingResult?.initial_remarks ?? "");
  const [isPending, setIsPending] = useState(false);

  async function decide(result: "pass" | "fail") {
    setIsPending(true);
    try {
      await reviewAuditSubmission(submissionId, { result, remarks: remarks || null });
      toast.success(result === "pass" ? "Marked as pass" : "Marked as fail — correction requested");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to submit review");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="space-y-3">
      {existingResult && (
        <p className="text-sm text-muted-foreground">
          Current result: <span className="font-medium">{existingResult.initial_result ?? "pending"}</span>
        </p>
      )}
      <Textarea
        placeholder="Remarks for the Team Leader (optional)"
        value={remarks}
        onChange={(e) => setRemarks(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => decide("pass")} disabled={isPending}>
          Pass
        </Button>
        <Button variant="destructive" onClick={() => decide("fail")} disabled={isPending}>
          Fail — request correction
        </Button>
      </div>
      {existingResult?.initial_released_at ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="secondary">Released to Team Leader</Badge>
          <span className="text-muted-foreground">
            Correction window: {new Date(existingResult.correction_window_start!).toLocaleString()} –{" "}
            {new Date(existingResult.correction_window_end!).toLocaleString()}
          </span>
        </div>
      ) : (
        existingResult?.initial_result && (
          <p className="text-muted-foreground text-xs">
            Not yet released to the Team Leader — release all reviewed submissions in this cycle at once from the
            cycle page.
          </p>
        )
      )}
    </div>
  );
}
