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
export function FileLink({ path, label }: { path: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleOpen() {
    setOpen(true);
    if (url) return;
    setLoading(true);
    const signed = await getEngagementFileUrl(path);
    setUrl(signed);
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
          {loading || !url ? (
            <p className="text-muted-foreground text-sm">Loading…</p>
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
