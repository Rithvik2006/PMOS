"use client";

import { useState } from "react";
import { NewsletterFlipbookDialog } from "./newsletter-flipbook-dialog";

export function NewsletterCard({
  title,
  departmentName,
  monthLabel,
  thumbnailUrl,
  pdfUrl,
}: {
  title: string;
  departmentName: string | null;
  monthLabel: string;
  thumbnailUrl: string;
  pdfUrl: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="group flex flex-col gap-2 text-left">
        <div className="bg-background aspect-[1/1.4142] w-full overflow-hidden rounded-md border shadow-sm transition-shadow group-hover:shadow-md">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={thumbnailUrl} alt={title} className="h-full w-full object-cover" />
        </div>
        <div>
          <p className="text-sm font-medium group-hover:underline">{title}</p>
          <p className="text-muted-foreground text-xs">
            {departmentName ?? "—"} · {monthLabel}
          </p>
        </div>
      </button>
      <div className="flex gap-2 text-xs">
        <a
          href={pdfUrl}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-muted-foreground hover:text-foreground hover:underline"
        >
          New tab
        </a>
        <span className="text-muted-foreground">·</span>
        <a
          href={pdfUrl}
          onClick={(e) => e.stopPropagation()}
          className="text-muted-foreground hover:text-foreground hover:underline"
        >
          Same tab
        </a>
      </div>
      <NewsletterFlipbookDialog open={open} onOpenChange={setOpen} title={title} pdfUrl={pdfUrl} />
    </>
  );
}
