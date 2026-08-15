"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { toggleLecImplementation } from "@/lib/actions/lec";

export function LecCheckbox({ lecPhaseId, isCompleted }: { lecPhaseId: string; isCompleted: boolean }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleChange() {
    setIsPending(true);
    try {
      await toggleLecImplementation(lecPhaseId, !isCompleted);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <input
      type="checkbox"
      checked={isCompleted}
      onChange={handleChange}
      disabled={isPending}
      className="size-4 cursor-pointer"
    />
  );
}
