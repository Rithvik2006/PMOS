"use client";

import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

// The details imported from the LC HR sheet that have no profile column:
// "More details" (org managers + the person) and, for org managers only,
// the private ones (parent/guardian contacts, membership undertaking).
export function MoreDetailsDialog({
  name,
  extra,
  sensitive,
}: {
  name: string;
  extra: Record<string, string> | null;
  sensitive: Record<string, string> | null;
}) {
  const extraEntries = Object.entries(extra ?? {});
  const sensitiveEntries = Object.entries(sensitive ?? {});
  if (extraEntries.length === 0 && sensitiveEntries.length === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>More details</DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
        </DialogHeader>
        <DetailList entries={extraEntries} />
        {sensitiveEntries.length > 0 && (
          <div className="space-y-2 border-t pt-3">
            <p className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
              <Lock className="size-3.5" /> Private — org managers only
            </p>
            <DetailList entries={sensitiveEntries} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function DetailList({ entries }: { entries: [string, string][] }) {
  return (
    <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(0,12rem)_1fr]">
      {entries.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="break-words whitespace-pre-wrap">
            {/^https?:\/\//.test(value) ? (
              <a href={value} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                {value}
              </a>
            ) : (
              value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
