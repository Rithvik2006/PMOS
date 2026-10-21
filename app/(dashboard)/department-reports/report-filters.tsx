"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Download, Presentation } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { REPORT_PERIOD_KINDS, type ReportPeriodKind } from "@/lib/report-period";

const KIND_LABELS: Record<ReportPeriodKind, string> = { week: "Week", month: "Month", quarter: "Quarter" };

export function ReportFilters({
  departments,
  departmentId,
  kind,
  periodKey,
  label,
  prevKey,
  nextKey,
  currentKeys,
}: {
  departments: { id: string; name: string }[];
  departmentId: string | null;
  kind: ReportPeriodKind;
  periodKey: string;
  label: string;
  prevKey: string;
  nextKey: string;
  currentKeys: Record<ReportPeriodKind, string>;
}) {
  const router = useRouter();
  const href = (patch: { department?: string | null; period?: ReportPeriodKind; key?: string }, base = "/department-reports") => {
    const qs = new URLSearchParams();
    const dep = patch.department !== undefined ? patch.department : departmentId;
    if (dep) qs.set("department", dep);
    qs.set("period", patch.period ?? kind);
    qs.set("key", patch.key ?? periodKey);
    return `${base}?${qs.toString()}`;
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Select value={departmentId ?? ""} onValueChange={(v) => v && router.push(href({ department: v }))}>
        <SelectTrigger className="w-60">
          <SelectValue placeholder="Department">
            {(v: string | null) => departments.find((d) => d.id === v)?.name ?? "Department"}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {departments.map((d) => (
            <SelectItem key={d.id} value={d.id}>
              {d.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className="bg-muted inline-flex rounded-md p-0.5 text-sm">
        {REPORT_PERIOD_KINDS.map((k) => (
          <Link
            key={k}
            href={href({ period: k, key: currentKeys[k] })}
            className={cn(
              "rounded px-3 py-1.5 transition-colors",
              k === kind ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {KIND_LABELS[k]}
          </Link>
        ))}
      </div>

      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon" aria-label="Previous period" nativeButton={false} render={<Link href={href({ key: prevKey })} />}>
          <ChevronLeft className="size-4" />
        </Button>
        <span className="min-w-44 text-center text-sm font-medium">{label}</span>
        <Button variant="outline" size="icon" aria-label="Next period" nativeButton={false} render={<Link href={href({ key: nextKey })} />}>
          <ChevronRight className="size-4" />
        </Button>
        {periodKey !== currentKeys[kind] && (
          <Button variant="ghost" size="sm" nativeButton={false} render={<Link href={href({ key: currentKeys[kind] })} />}>
            Current
          </Button>
        )}
      </div>

      {departmentId && (
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" nativeButton={false} render={<a href={href({}, "/department-reports/pdf")} download />}>
            <Download className="size-4" />
            Download PDF
          </Button>
          <Button variant="outline" size="sm" nativeButton={false} render={<a href={href({}, "/department-reports/ppt")} download />}>
            <Presentation className="size-4" />
            Download PPT
          </Button>
        </div>
      )}
    </div>
  );
}
