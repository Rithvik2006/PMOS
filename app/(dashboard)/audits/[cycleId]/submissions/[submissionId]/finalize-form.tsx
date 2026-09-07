"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { finalizeAuditResult } from "@/lib/actions/audit-finalize";
import { formatIST } from "@/lib/date";
import type { Tables } from "@/lib/types/database.types";

// Finalizes the pass/fail decision for one submission. Releasing the final
// status to the Team Leader happens in bulk for the whole cycle from the
// cycle page, not per submission.
export function FinalizeForm({
  submissionId,
  result,
}: {
  submissionId: string;
  result: Tables<"audit_results">;
}) {
  const router = useRouter();
  const [remarks, setRemarks] = useState(result.final_remarks ?? "");
  const [isPending, setIsPending] = useState(false);

  async function finalize(finalResult: "pass" | "fail") {
    setIsPending(true);
    try {
      await finalizeAuditResult(submissionId, { result: finalResult, remarks: remarks || null });
      toast.success("Result finalized");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to finalize");
    } finally {
      setIsPending(false);
    }
  }

  if (!result.initial_released_at) {
    return (
      <p className="text-sm text-muted-foreground">
        Release the initial result to the Team Leader (from the cycle page) to open the correction window before
        finalizing.
      </p>
    );
  }

  const windowEnd = result.correction_window_end ? new Date(result.correction_window_end) : null;
  const windowClosed = windowEnd ? windowEnd.getTime() <= Date.now() : false;

  // Once released, changing the result here is a correction, not a first
  // finalize — it takes effect immediately (no separate re-release step,
  // `is_released` is left as-is) and the Team Leader is notified.
  return (
    <div className="space-y-3">
      {result.is_released ? (
        <div className="space-y-1 text-sm">
          <p>
            Final result:{" "}
            <Badge variant={result.final_result === "pass" ? "success" : "destructive"}>
              {result.final_result}
            </Badge>
          </p>
          <p className="text-muted-foreground">
            Released to the Team Leader. Changing it below corrects what they see immediately.
          </p>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Correction window {windowClosed ? "closed" : "is open"}
            {windowEnd && ` at ${formatIST(windowEnd.toISOString())}`}. Finalize now — the final status is released
            to all Team Leaders at once from the cycle page, any time during or after the window.
          </p>
          {result.final_result && (
            <p className="text-sm text-muted-foreground">
              Finalized as <span className="font-medium">{result.final_result}</span> — not yet released.
            </p>
          )}
        </>
      )}
      <Textarea
        placeholder="Final remarks (optional)"
        value={remarks}
        onChange={(e) => setRemarks(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => finalize("pass")} disabled={isPending}>
          {result.is_released ? "Correct to pass" : "Finalize as pass"}
        </Button>
        <Button variant="destructive" onClick={() => finalize("fail")} disabled={isPending}>
          {result.is_released ? "Correct to fail" : "Finalize as fail"}
        </Button>
      </div>
    </div>
  );
}
