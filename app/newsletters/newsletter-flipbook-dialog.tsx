"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import dynamic from "next/dynamic";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// react-pageflip's own prop types mark every FlipSetting field as required,
// which doesn't match how the component is actually used (sensible
// defaults for anything you don't pass) — cast to a loose prop type rather
// than fighting that.
const HTMLFlipBook = dynamic(() => import("react-pageflip"), { ssr: false }) as unknown as ComponentType<
  Record<string, unknown> & { children: React.ReactNode }
>;

function useFlipbookSize() {
  const [size, setSize] = useState({ width: 320, height: 452 });
  useEffect(() => {
    function compute() {
      const maxWidth = Math.min(window.innerWidth - 80, 460);
      const width = Math.max(240, maxWidth);
      setSize({ width, height: Math.round(width * 1.4142) });
    }
    compute();
    window.addEventListener("resize", compute);
    return () => window.removeEventListener("resize", compute);
  }, []);
  return size;
}

export function NewsletterFlipbookDialog({
  open,
  onOpenChange,
  title,
  pdfUrl,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  pdfUrl: string;
}) {
  const [pages, setPages] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedFor = useRef<string | null>(null);
  const { width, height } = useFlipbookSize();

  useEffect(() => {
    if (!open || loadedFor.current === pdfUrl) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPages([]);

    (async () => {
      try {
        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const pdf = await pdfjsLib.getDocument({ url: pdfUrl }).promise;
        let renderedCount = 0;
        for (let i = 1; i <= pdf.numPages; i++) {
          if (cancelled) return;
          const page = await pdf.getPage(i);
          // 1.2 instead of 1.5 — noticeably faster to render and encode
          // with barely any visible quality loss at flipbook size.
          const viewport = page.getViewport({ scale: 1.2 });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext("2d");
          if (!ctx) continue;
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
          if (cancelled) return;
          // Append page-by-page so the book appears as soon as page 1 is
          // ready instead of blocking on every page rendering first — the
          // biggest lever on perceived wait time for longer newsletters.
          setPages((prev) => [...prev, dataUrl]);
          renderedCount++;
          if (renderedCount === 1) setLoading(false);
        }
        if (!cancelled) loadedFor.current = pdfUrl;
      } catch {
        if (!cancelled) {
          setError("Couldn't render this as a flipbook — it may not be a PDF.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, pdfUrl]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] w-fit max-w-[calc(100%-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
          <span className="text-muted-foreground">Flipbook taking too long?</span>
          <a href={pdfUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">
            Open in a new tab
          </a>
          <a href={pdfUrl} className="text-primary hover:underline">
            Open in this tab
          </a>
        </div>

        <div className="flex min-h-[300px] items-center justify-center py-2">
          {loading && pages.length === 0 && (
            <p className="text-muted-foreground text-sm">Loading newsletter…</p>
          )}
          {error && (
            <div className="space-y-2 text-center">
              <p className="text-destructive text-sm">{error}</p>
              <a href={pdfUrl} target="_blank" rel="noreferrer" className="text-primary text-sm hover:underline">
                Open the original file instead
              </a>
            </div>
          )}
          {!error && pages.length > 0 && (
            <HTMLFlipBook
              width={width}
              height={height}
              size="fixed"
              minWidth={200}
              maxWidth={600}
              minHeight={280}
              maxHeight={850}
              showCover
              maxShadowOpacity={0.5}
              className="mx-auto"
              style={{}}
            >
              {pages.map((src, i) => (
                <div key={i} className="bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={`Page ${i + 1}`} className="h-full w-full object-contain" />
                </div>
              ))}
            </HTMLFlipBook>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
