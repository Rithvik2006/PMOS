"use client";

import Link from "next/link";
import { Download, FileText, Presentation } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { downloadCsv } from "@/lib/csv-export";

type Row = { team: string; name: string; section: string; question: string; answer: string; remarks: string };

const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;

export function ReportToolbar({
  meetingId,
  anonymous,
  filename,
  rows,
}: {
  meetingId: string;
  anonymous: boolean;
  filename: string;
  rows: Row[];
}) {
  function handleCsv() {
    const header = anonymous
      ? ["Team", "Section", "Question", "Answer", "Remarks"]
      : ["Team", "Member", "Section", "Question", "Answer", "Remarks"];
    const lines = [header.map(esc).join(",")];
    for (const r of rows) {
      const cols = anonymous
        ? [r.team, r.section, r.question, r.answer, r.remarks]
        : [r.team, r.name, r.section, r.question, r.answer, r.remarks];
      lines.push(cols.map(esc).join(","));
    }
    // BOM so Excel opens it as UTF-8.
    downloadCsv(filename, "﻿" + lines.join("\n"));
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
      <div className="bg-muted inline-flex rounded-md p-0.5 text-sm">
        {[
          { label: "With names", href: `/gb-meetings/${meetingId}/report`, active: !anonymous },
          { label: "Anonymous", href: `/gb-meetings/${meetingId}/report?view=anonymous`, active: anonymous },
        ].map((v) => (
          <Link
            key={v.label}
            href={v.href}
            prefetch={false}
            className={cn(
              "rounded px-3 py-1.5 transition-colors",
              v.active ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {v.label}
          </Link>
        ))}
      </div>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<a href={`/gb-meetings/${meetingId}/report/pdf${anonymous ? "?view=anonymous" : ""}`} download />}
        >
          <FileText className="size-4" />
          Download PDF
        </Button>
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<a href={`/gb-meetings/${meetingId}/report/ppt${anonymous ? "?view=anonymous" : ""}`} download />}
        >
          <Presentation className="size-4" />
          Download PPT
        </Button>
        <Button variant="outline" size="sm" onClick={handleCsv}>
          <Download className="size-4" />
          Download CSV
        </Button>
      </div>
    </div>
  );
}
