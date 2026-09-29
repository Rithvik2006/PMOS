"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TableCell, TableRow } from "@/components/ui/table";
import { ATTENDANCE_STATUS_LABELS, ATTENDANCE_STATUS_BADGE_VARIANT } from "@/lib/validation/attendance";
import { computePercentage, pctBadgeVariant, type UnifiedRecord } from "./attendance-helpers";

// The summary tables (Senior Manager Attendance / per-team Junior Manager
// tables) used to only ever show the single most recent record — everything
// before it was invisible without going elsewhere. This expands in place to
// the full history instead of adding a separate page/dialog.
export function AttendanceSubjectRow({ name, records }: { name: string; records: UnifiedRecord[] }) {
  const [expanded, setExpanded] = useState(false);
  const pct = computePercentage(records);
  const mostRecent = records[0];
  const canExpand = records.length > 0;

  return (
    <>
      <TableRow
        className={canExpand ? "cursor-pointer" : undefined}
        onClick={canExpand ? () => setExpanded((e) => !e) : undefined}
      >
        <TableCell className="font-medium">
          <span className="flex items-center gap-1.5">
            {canExpand &&
              (expanded ? (
                <ChevronDown className="text-muted-foreground size-4 shrink-0" />
              ) : (
                <ChevronRight className="text-muted-foreground size-4 shrink-0" />
              ))}
            {name}
          </span>
        </TableCell>
        <TableCell>
          {pct === null ? <Badge variant="outline">No data</Badge> : <Badge variant={pctBadgeVariant(pct)}>{pct}%</Badge>}
        </TableCell>
        <TableCell>{records.length}</TableCell>
        <TableCell className="text-muted-foreground">
          {mostRecent
            ? `${mostRecent.eventName} (${mostRecent.eventDate}) — ${ATTENDANCE_STATUS_LABELS[mostRecent.status as keyof typeof ATTENDANCE_STATUS_LABELS]}`
            : "—"}
        </TableCell>
      </TableRow>
      {expanded && canExpand && (
        <TableRow>
          <TableCell colSpan={4} className="bg-muted/30 p-3">
            <p className="text-muted-foreground mb-2 text-xs font-medium">
              All {records.length} record{records.length === 1 ? "" : "s"}
            </p>
            <div className="space-y-1.5">
              {records.map((r, i) => (
                <div key={i} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
                  <span className="font-medium">{r.eventName}</span>
                  <span className="text-muted-foreground">{r.eventDate}</span>
                  <Badge variant={ATTENDANCE_STATUS_BADGE_VARIANT[r.status as keyof typeof ATTENDANCE_STATUS_BADGE_VARIANT]}>
                    {ATTENDANCE_STATUS_LABELS[r.status as keyof typeof ATTENDANCE_STATUS_LABELS]}
                  </Badge>
                </div>
              ))}
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}
