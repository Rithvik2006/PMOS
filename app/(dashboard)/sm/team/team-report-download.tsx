"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Download, Presentation } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { REPORT_PERIOD_KINDS, buildReportPeriod, currentPeriodKey, shiftReportPeriod, type ReportPeriodKind } from "@/lib/report-period";

const KIND_LABELS: Record<ReportPeriodKind, string> = { week: "Week", month: "Month", quarter: "Quarter" };

// A Senior Manager's own team report, as a PDF or a presentation, for a
// week, month or quarter. Shown only while the org-wide switch on
// Department Reports is on; the download routes check that again.
export function TeamReportDownload({ teamId }: { teamId: string }) {
  const [kind, setKind] = useState<ReportPeriodKind>("month");
  const [key, setKey] = useState(() => currentPeriodKey("month"));
  const period = buildReportPeriod(kind, key);
  const href = (format: "pdf" | "ppt") =>
    `/department-reports/${format}?${new URLSearchParams({ team: teamId, period: period.kind, key: period.key }).toString()}`;

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-3 p-4">
        <div className="mr-auto">
          <p className="font-medium">Team report</p>
          <p className="text-muted-foreground text-xs">Your team&apos;s tasks, targets, performance, engagements and rewards.</p>
        </div>

        <div className="bg-muted inline-flex rounded-md p-0.5 text-sm" role="group" aria-label="Report period">
          {REPORT_PERIOD_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={k === kind}
              onClick={() => {
                setKind(k);
                setKey(currentPeriodKey(k));
              }}
              className={cn(
                "rounded px-3 py-1.5 transition-colors",
                k === kind ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {KIND_LABELS[k]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label="Previous period" onClick={() => setKey(shiftReportPeriod(period, -1))}>
            <ChevronLeft className="size-4" />
          </Button>
          <span className="min-w-44 text-center text-sm font-medium" aria-label="Selected period">
            {period.label}
          </span>
          <Button variant="outline" size="icon" aria-label="Next period" onClick={() => setKey(shiftReportPeriod(period, 1))}>
            <ChevronRight className="size-4" />
          </Button>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" size="sm" nativeButton={false} render={<a href={href("pdf")} download />}>
            <Download className="size-4" />
            Download PDF
          </Button>
          <Button variant="outline" size="sm" nativeButton={false} render={<a href={href("ppt")} download />}>
            <Presentation className="size-4" />
            Download PPT
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
