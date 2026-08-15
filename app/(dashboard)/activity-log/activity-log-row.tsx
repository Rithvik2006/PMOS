"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import type { Json } from "@/lib/types/database.types";

export function ActivityLogRow({
  timestamp,
  actorName,
  actorRole,
  module,
  action,
  reason,
  previousValue,
  newValue,
}: {
  timestamp: string;
  actorName: string;
  actorRole: string | null;
  module: string;
  action: string;
  reason: string | null;
  previousValue: Json | null;
  newValue: Json | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const hasDiff = previousValue !== null || newValue !== null;

  return (
    <>
      <TableRow>
        <TableCell className="whitespace-nowrap text-sm">
          {new Date(timestamp).toLocaleString()}
        </TableCell>
        <TableCell className="text-sm">
          {actorName}
          {actorRole && <span className="text-muted-foreground"> · {actorRole}</span>}
        </TableCell>
        <TableCell className="text-sm">{humanize(module)}</TableCell>
        <TableCell className="text-sm">{action}</TableCell>
        <TableCell className="text-sm">{reason ?? "—"}</TableCell>
        <TableCell className="text-right">
          {hasDiff && (
            <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => !v)}>
              {expanded ? "Hide" : "View"}
            </Button>
          )}
        </TableCell>
      </TableRow>
      {expanded && (
        <TableRow>
          <TableCell colSpan={6} className="bg-muted/30">
            <div className="grid grid-cols-1 gap-3 p-2 text-xs sm:grid-cols-2">
              <div>
                <p className="mb-1 font-medium text-muted-foreground">Before</p>
                <pre className="overflow-x-auto rounded-md bg-background p-2">
                  {previousValue ? JSON.stringify(previousValue, null, 2) : "—"}
                </pre>
              </div>
              <div>
                <p className="mb-1 font-medium text-muted-foreground">After</p>
                <pre className="overflow-x-auto rounded-md bg-background p-2">
                  {newValue ? JSON.stringify(newValue, null, 2) : "—"}
                </pre>
              </div>
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

function humanize(key: string) {
  return key
    .split("_")
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join(" ");
}
