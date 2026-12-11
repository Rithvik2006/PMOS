"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { loadRequiredAuditModule } from "@/lib/actions/audit-module-preview";
import { AUDIT_MODULE_LABELS, type AuditModuleKey } from "@/lib/audit-modules";
import { formatIST } from "@/lib/date";
import { PerformancePreview } from "./performance-preview";

export function ModulePreviewDialog({ cycleId, submissionId, moduleKey }: {
  cycleId: string;
  submissionId: string;
  moduleKey: AuditModuleKey;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof loadRequiredAuditModule>> | null>(null);
  const [failed, setFailed] = useState(false);
  const title = AUDIT_MODULE_LABELS[moduleKey];

  function load() {
    setFailed(false);
    setPreview(null);
    startTransition(async () => {
      try {
        setPreview(await loadRequiredAuditModule({ cycleId, submissionId, key: moduleKey }));
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      setOpen(next);
      if (next && !pending) load();
    }}>
      <DialogTrigger render={<Button variant="outline" size="xs" aria-label={`Preview ${title}`} />}>View updates</DialogTrigger>
      <DialogContent className={moduleKey === "performance" ? "sm:max-w-3xl" : "sm:max-w-xl"}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {moduleKey === "performance" ? "Team Leader and Junior Manager Target vs Achieved (TvA), plus weekly tasks." : "Current entries for this audit requirement, newest first."} Entries may have changed since submission.
          </DialogDescription>
        </DialogHeader>
        {pending && <p role="status" className="text-muted-foreground">Loading entries…</p>}
        {failed && !pending && <div className="space-y-2">
          <p role="alert" className="text-destructive">Couldn’t load this preview.</p>
          <Button variant="outline" size="sm" onClick={load}>Try again</Button>
        </div>}
        {preview && !pending && (
          <div className="max-h-[62dvh] min-w-0 space-y-3 overflow-y-auto pr-1">
            {preview.rows.length === 0 && <p className="text-muted-foreground">No entries are visible for this requirement.</p>}
            {moduleKey === "performance" ? <PerformancePreview rows={preview.rows} /> : preview.rows.map(({ title: name, updatedAt, fields }, index) => (
              <article key={index} className="rounded-lg border">
                <div className="bg-muted/45 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-t-lg border-b px-3 py-2">
                  <h3 className="min-w-0 font-semibold break-words">{name}</h3>
                  <p className="text-muted-foreground text-xs">{formatIST(updatedAt)}</p>
                </div>
                {fields.length ? (
                  <dl className="divide-y px-3">
                    {fields.map(({ label, value }) => (
                      <div key={label} className="grid gap-1 py-2 sm:grid-cols-[minmax(0,8rem)_minmax(0,1fr)] sm:gap-3">
                        <dt className="text-muted-foreground text-xs font-medium">{label}</dt>
                        <dd className="whitespace-pre-wrap wrap-anywhere break-words">{value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : <p className="text-muted-foreground px-3 py-2 text-xs">No preview fields filled in.</p>}
              </article>
            ))}
            {preview.truncated && <p className="text-muted-foreground text-xs">
              {moduleKey === "performance" ? "Showing up to 25 recent entries each for Team Leader TvA, Junior Manager TvA, and weekly tasks." : "Showing the 25 most recently updated entries."}
            </p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
