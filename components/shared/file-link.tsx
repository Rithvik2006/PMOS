"use client";

import { useEffect, useState } from "react";
import { getEngagementFileUrl } from "@/lib/storage";

export function FileLink({ path, label }: { path: string; label: string }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getEngagementFileUrl(path).then((u) => {
      if (!cancelled) setUrl(u);
    });
    return () => {
      cancelled = true;
    };
  }, [path]);

  if (!url) return <span className="text-muted-foreground text-sm">{label}…</span>;

  return (
    <a href={url} target="_blank" rel="noreferrer" className="text-primary text-sm hover:underline">
      {label}
    </a>
  );
}
