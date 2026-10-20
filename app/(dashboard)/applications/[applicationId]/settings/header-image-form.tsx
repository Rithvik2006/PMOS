"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { updateApplicationHeaderImage } from "@/lib/actions/applications";
import { uploadApplicationHeaderFile, removeApplicationHeaderFile } from "@/lib/storage";

const MAX_BYTES = 10 * 1024 * 1024;

export function HeaderImageForm({
  applicationId,
  initialUrl,
}: {
  applicationId: string;
  initialUrl: string | null;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState<string | null>(initialUrl);
  const [isBusy, setIsBusy] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Choose an image file.");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("Image must be 10 MB or smaller.");
      return;
    }
    setIsBusy(true);
    try {
      const previous = url;
      const uploaded = await uploadApplicationHeaderFile(applicationId, file);
      await updateApplicationHeaderImage(applicationId, uploaded);
      setUrl(uploaded);
      if (previous) await removeApplicationHeaderFile(previous).catch(() => {});
      toast.success("Header image updated");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to upload header image");
    } finally {
      setIsBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function handleRemove() {
    if (!url) return;
    setIsBusy(true);
    try {
      await updateApplicationHeaderImage(applicationId, null);
      await removeApplicationHeaderFile(url).catch(() => {});
      setUrl(null);
      toast.success("Header image removed");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove header image");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Header image</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-muted-foreground text-sm">
          Shown as a banner at the top of the form, like a Google Forms header. A wide image (about 4:1) works best.
        </p>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="Header preview" className="aspect-[4/1] w-full rounded-lg border object-cover" />
        ) : (
          <div className="text-muted-foreground flex aspect-[4/1] w-full items-center justify-center rounded-lg border border-dashed text-sm">
            No header image
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <div className="flex gap-2">
          <Button type="button" variant="outline" disabled={isBusy} onClick={() => inputRef.current?.click()}>
            <ImagePlus className="size-4" />
            {isBusy ? "Working..." : url ? "Replace image" : "Upload image"}
          </Button>
          {url && (
            <Button type="button" variant="ghost" disabled={isBusy} onClick={handleRemove}>
              <Trash2 className="size-4" />
              Remove
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
