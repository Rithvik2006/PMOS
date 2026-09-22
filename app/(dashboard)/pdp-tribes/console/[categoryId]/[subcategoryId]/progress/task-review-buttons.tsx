"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { reviewPdpTaskSubmission } from "@/lib/actions/pdp-tribes";

export function TaskReviewButtons({ submissionId }: { submissionId: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState<"approved" | "rejected" | null>(null);

  async function handleReview(status: "approved" | "rejected") {
    setIsPending(status);
    try {
      await reviewPdpTaskSubmission(submissionId, { status });
      toast.success(status === "approved" ? "Task approved" : "Sent back for rework");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to review submission");
    } finally {
      setIsPending(null);
    }
  }

  return (
    <div className="flex justify-end gap-1">
      <Button size="sm" variant="destructive" onClick={() => handleReview("rejected")} disabled={isPending !== null}>
        {isPending === "rejected" ? "Saving..." : "Reject"}
      </Button>
      <Button size="sm" onClick={() => handleReview("approved")} disabled={isPending !== null}>
        {isPending === "approved" ? "Saving..." : "Approve"}
      </Button>
    </div>
  );
}
