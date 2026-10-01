"use client";

import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { signOutToHome } from "@/lib/actions/auth";

// Same look as BackLink, but signs the user out first — see signOutToHome.
export function SignOutBackToHome() {
  const [isPending, setIsPending] = useState(false);

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={async () => {
        setIsPending(true);
        await signOutToHome();
      }}
      className="text-muted-foreground hover:text-foreground mb-3 inline-flex items-center gap-1 text-sm disabled:opacity-60"
    >
      <ArrowLeft className="size-4" />
      Back to home
    </button>
  );
}
