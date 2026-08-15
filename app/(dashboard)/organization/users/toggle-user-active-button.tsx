"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { setUserActive } from "@/lib/actions/users";

export function ToggleUserActiveButton({ id, isActive }: { id: string; isActive: boolean }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      await setUserActive(id, !isActive);
      toast.success(isActive ? "User disabled" : "User re-enabled");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update user");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={handleClick} disabled={isPending}>
      {isActive ? "Disable" : "Enable"}
    </Button>
  );
}
