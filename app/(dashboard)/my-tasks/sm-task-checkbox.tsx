"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { toggleSmTask } from "@/lib/actions/sm-tasks";

export function SmTaskCheckbox({ id, isCompleted }: { id: string; isCompleted: boolean }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleChange(checked: boolean) {
    setIsPending(true);
    try {
      await toggleSmTask(id, checked);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    } finally {
      setIsPending(false);
    }
  }

  return <Checkbox checked={isCompleted} disabled={isPending} onCheckedChange={(v) => handleChange(!!v)} />;
}
