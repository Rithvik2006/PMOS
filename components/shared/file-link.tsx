"use client";

import { useState } from "react";
import { getEngagementFileUrl } from "@/lib/storage";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp"];

function isImagePath(path: string) {
  const ext = path.split(".").pop()?.toLowerCase();
  return !!ext && IMAGE_EXTENSIONS.includes(ext);
}

// Opens uploaded files in an in-app dialog (with a Close button) rather than
// a plain target="_blank" link, so there's always an obvious way back to the
// app instead of relying on the browser/webview's own chrome.
//
// `resolveUrl` defaults to the engagement-files resolver so every existing
// call site keeps working unchanged; pass a different one (e.g.
// getAuditFileUrl) to point this at another private bucket.
export function FileLink({
  path,
  label,
  resolveUrl = getEngagementFileUrl,
}: {
  path: string;
  label: string;
  resolveUrl?: (path: string) => Promise<{ url: string | null; error: string | null }>;
}) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleOpen() {
    setOpen(true);
    if (url) return;
    setLoading(true);
    setError(null);
    const { url: signed, error: signError } = await resolveUrl(path);
    setUrl(signed);
    setError(signError);
    setLoading(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="text-primary text-sm hover:underline"
      >
        {label}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
          </DialogHeader>
          {loading ? (
            <p className="text-muted-foreground text-sm">Loading…</p>
          ) : error || !url ? (
            <div className="space-y-2">
              <p className="text-destructive text-sm">
                Couldn&apos;t load this file{error ? `: ${error}` : "."}
              </p>
              <Button variant="outline" size="sm" onClick={handleOpen}>
                Retry
              </Button>
            </div>
          ) : isImagePath(path) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={label} className="max-h-[70vh] w-full object-contain" />
          ) : (
            <p className="text-sm">
              <a href={url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                Open file in a new tab
              </a>
            </p>
          )}
          <DialogFooter showCloseButton />
        </DialogContent>
      </Dialog>
    </>
  );
}
