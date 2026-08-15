"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteUser } from "@/lib/actions/users";

export function DeleteUserButton({ id, fullName }: { id: string; fullName: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    if (!window.confirm(`Permanently delete ${fullName}? This cannot be undone.`)) return;
    setIsPending(true);
    try {
      await deleteUser(id);
      toast.success("User deleted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete user");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="destructive" size="sm" onClick={handleClick} disabled={isPending}>
      Delete
    </Button>
  );
}
