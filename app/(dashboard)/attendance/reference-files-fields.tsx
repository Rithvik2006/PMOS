"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { uploadEngagementFile } from "@/lib/storage";

// Shared by both the single-person and bulk attendance dialogs — lets
// Admin/LCP/PM Manager/VP attach an agenda picture, Minutes of Meeting, and
// screenshots/pictures to an attendance record, for the recorded Junior/
// Senior Manager(s) to see as reference material. Purely presentational
// (value/onChange), so each dialog owns its own state.

export function SingleFileField({
  label,
  teamId,
  path,
  onUploaded,
  accept,
  disabled,
}: {
  label: string;
  teamId: string;
  path: string;
  onUploaded: (path: string) => void;
  accept: string;
  disabled?: boolean;
}) {
  const [isUploading, setIsUploading] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!teamId) {
      toast.error("Select who this record is for before attaching files");
      return;
    }
    setIsUploading(true);
    try {
      const uploadedPath = await uploadEngagementFile(teamId, file);
      onUploaded(uploadedPath);
      toast.success(`${label} uploaded`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to upload ${label}`);
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium">{label}</label>
      <Input type="file" accept={accept} onChange={handleFile} disabled={isUploading || disabled} />
      {isUploading && <p className="text-muted-foreground text-xs">Uploading…</p>}
      {!isUploading && path && <p className="text-xs text-success">Uploaded ✓</p>}
    </div>
  );
}

export function ScreenshotsField({
  teamId,
  paths,
  onChange,
  disabled,
}: {
  teamId: string;
  paths: string[];
  onChange: (paths: string[]) => void;
  disabled?: boolean;
}) {
  const [isUploading, setIsUploading] = useState(false);

  async function handleFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    if (!teamId) {
      toast.error("Select who this record is for before attaching files");
      return;
    }
    setIsUploading(true);
    const uploaded: string[] = [];
    const errors: string[] = [];
    for (const file of files) {
      try {
        uploaded.push(await uploadEngagementFile(teamId, file));
      } catch (err) {
        errors.push(err instanceof Error ? err.message : "Unknown error");
      }
    }
    setIsUploading(false);
    if (uploaded.length > 0) {
      onChange([...paths, ...uploaded]);
      toast.success(`${uploaded.length} screenshot${uploaded.length === 1 ? "" : "s"} uploaded`);
    }
    if (errors.length > 0) {
      toast.error(`Failed to upload ${errors.length} screenshot${errors.length === 1 ? "" : "s"}: ${errors[0]}`);
    }
  }

  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium">Screenshots / pictures from the meeting (optional, for their reference)</label>
      <Input type="file" accept="image/*" multiple onChange={handleFiles} disabled={isUploading || disabled} />
      {isUploading && <p className="text-muted-foreground text-xs">Uploading…</p>}
      {paths.length > 0 && (
        <ul className="space-y-1">
          {paths.map((path) => (
            <li key={path} className="flex items-center justify-between text-xs">
              <span className="text-success">{path.split("/").pop()}</span>
              <button
                type="button"
                className="text-muted-foreground hover:text-destructive"
                onClick={() => onChange(paths.filter((p) => p !== path))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
