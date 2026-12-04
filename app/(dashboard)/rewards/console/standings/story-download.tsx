"use client";

import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { recordStory, type StoryMember } from "./story-video";

export function StoryDownload({ month, period, members, memberCount }: {
  month: string;
  period: string;
  members: StoryMember[];
  memberCount: number;
}) {
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [downloadUrl, setDownloadUrl] = useState("");
  const active = useRef<AbortController | null>(null);
  const url = useRef("");
  const filename = `Inaam-Naama-${period}.mp4`;

  useEffect(() => () => {
    active.current?.abort();
    if (url.current) URL.revokeObjectURL(url.current);
  }, []);

  async function download() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setProgress(0);
    setError("");
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = "";
    setDownloadUrl("");
    try {
      const blob = await recordStory({ month, members, memberCount, signal: controller.signal, onProgress: setProgress });
      if (controller.signal.aborted) return;
      url.current = URL.createObjectURL(blob);
      setDownloadUrl(url.current);
      const link = document.createElement("a");
      link.href = url.current;
      link.download = filename;
      link.click();
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Couldn’t create the Story video.");
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setProgress(null);
    }
  }

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" disabled={!members.length || progress !== null} onClick={download}>
          <Download aria-hidden="true" />
          {progress === null ? "Download Story video" : `Preparing video · ${progress}%`}
        </Button>
        {downloadUrl && <a href={downloadUrl} download={filename} className="text-primary text-sm underline">Download again</a>}
      </div>
      {progress !== null && <p className="text-muted-foreground text-xs" role="status">Keep this tab open while TEA loads the photos and prepares the video.</p>}
      {error && <p className="text-destructive text-sm" role="alert">{error}</p>}
    </div>
  );
}
