"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { setPageArchived } from "@/lib/actions/archived-pages";

export function ArchivePageSwitch({ href, label, archived }: { href: string; label: string; archived: boolean }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleChange(next: boolean) {
    setIsPending(true);
    const { error } = await setPageArchived(href, next);
    setIsPending(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success(next ? `${label} archived` : `${label} restored`);
    router.refresh();
  }

  return <Switch checked={archived} onCheckedChange={handleChange} disabled={isPending} aria-label={`Archive ${label}`} />;
}
