"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Download, FolderDown, Loader2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { recordFilesBackup, resetForNewTerm, retryFileCleanup, type ResetSummary } from "@/lib/actions/new-term";
import type { BackupStatus, StoredFile } from "@/lib/new-term";

type Stats = { tables: number; rows: number; logins: number; loginsKept: number; files: number; fileBytes: number };

// Chrome and Edge can save into a folder the person picks.
type DirHandle = {
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirHandle>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<{
    getFile(): Promise<File>;
    createWritable(): Promise<WritableStream<Uint8Array> & { close(): Promise<void> }>;
  }>;
};
type PickerWindow = Window & { showDirectoryPicker?: (options?: { mode?: "readwrite" }) => Promise<DirHandle> };

function size(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(0)} MB`;
  return `${Math.ceil(bytes / 1024)} KB`;
}

function when(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

// A key's folders and file name, made safe for Windows and Mac file names.
function pathParts(source: string, key: string): string[] {
  return [...source.split("/"), ...key.split("/")]
    .filter((p) => p && p !== "." && p !== "..")
    .map((p) => p.replace(/[<>:"\\|?*\u0000-\u001F]/g, "_").slice(0, 150));
}

async function saveFile(root: DirHandle, file: StoredFile): Promise<void> {
  const parts = pathParts(file.source, file.key);
  let dir = root;
  for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create: true });
  const handle = await dir.getFileHandle(parts[parts.length - 1], { create: true });
  // Already saved by an earlier run: skip it.
  if (file.size > 0 && (await handle.getFile()).size === file.size) return;
  const res = await fetch(`/organization/new-term/files?source=${encodeURIComponent(file.source)}&key=${encodeURIComponent(file.key)}`);
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const writable = await handle.createWritable();
  await res.body.pipeTo(writable);
}

function Done({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-success flex items-center gap-1.5 text-sm font-medium">
      <CheckCircle2 className="size-4" /> {children}
    </p>
  );
}

export function NewTermSteps({
  phrase,
  stats,
  backups,
  lastReset,
}: {
  phrase: string;
  stats: Stats;
  backups: BackupStatus;
  lastReset: { at: string; by: string | null; filesFailed: number } | null;
}) {
  const router = useRouter();
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; bytes: number; failed: StoredFile[] } | null>(null);
  const [downloading, setDownloading] = useState(false);
  const rootRef = useRef<DirHandle | null>(null);
  const [keepTemplates, setKeepTemplates] = useState(true);
  const [typed, setTyped] = useState("");
  const [resetting, setResetting] = useState(false);
  const [summary, setSummary] = useState<ResetSummary | null>(null);
  const [retrying, setRetrying] = useState(false);

  async function downloadData() {
    setExporting(true);
    try {
      const res = await fetch("/organization/new-term/export");
      if (!res.ok) throw new Error(`The download failed (HTTP ${res.status}).`);
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "TEA-data.xlsx";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      toast.success(`Saved ${name}`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The download failed.");
    } finally {
      setExporting(false);
    }
  }

  async function downloadFiles(onlyThese?: StoredFile[]) {
    const picker = (window as PickerWindow).showDirectoryPicker;
    if (!picker) {
      toast.error("Saving a folder of files needs Chrome or Edge on a computer.");
      return;
    }
    try {
      if (!rootRef.current) {
        const base = await picker({ mode: "readwrite" });
        rootRef.current = await base.getDirectoryHandle(`TEA-files-${new Date().toISOString().slice(0, 10)}`, { create: true });
      }
    } catch {
      return; // The person closed the folder picker.
    }
    setDownloading(true);
    try {
      let files = onlyThese;
      if (!files) {
        const res = await fetch("/organization/new-term/files");
        if (!res.ok) throw new Error(`Couldn't list the files (HTTP ${res.status}).`);
        files = ((await res.json()) as { files: StoredFile[] }).files;
      }
      const total = onlyThese ? (progress?.total ?? files.length) : files.length;
      let done = onlyThese ? total - files.length : 0;
      let bytes = 0;
      const failed: StoredFile[] = [];
      setProgress({ done, total, bytes, failed: [] });
      const queue = [...files];
      async function worker() {
        for (let file = queue.shift(); file; file = queue.shift()) {
          try {
            await saveFile(rootRef.current!, file);
            bytes += file.size;
          } catch {
            failed.push(file);
          }
          done++;
          setProgress({ done, total, bytes, failed: [...failed] });
        }
      }
      await Promise.all(Array.from({ length: 4 }, worker));
      if (failed.length === 0) {
        await recordFilesBackup(total, 0);
        toast.success(`All ${total} files saved.`);
        router.refresh();
      } else {
        toast.error(`${failed.length} files didn't save. Try those again.`);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The files download stopped.");
    } finally {
      setDownloading(false);
    }
  }

  async function reset() {
    if (!window.confirm("This deletes the term's data, logins and files for good. Continue?")) return;
    setResetting(true);
    try {
      const res = await resetForNewTerm({ keepTemplates, phrase: typed });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setSummary(res.summary);
      setTyped("");
      toast.success("TEA has been cleared for the new term.");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The reset failed.");
    } finally {
      setResetting(false);
    }
  }

  async function retry() {
    setRetrying(true);
    try {
      const res = await retryFileCleanup();
      if (!res.ok) toast.error(res.error);
      else if (res.failed.length) toast.error(`${res.deleted} deleted, ${res.failed.length} still left.`);
      else toast.success(`${res.deleted} leftover files deleted.`);
      router.refresh();
    } finally {
      setRetrying(false);
    }
  }

  // The files download only counts if it covered every file there is now.
  const filesShort = !!backups.files && backups.files.total < stats.files;
  const ready = !!backups.data && !!backups.files && !filesShort;
  const canReset = ready && typed.trim() === phrase && !resetting;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>What TEA holds now</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
          <div>
            <p className="text-2xl font-semibold">{stats.rows.toLocaleString()}</p>
            <p className="text-muted-foreground">records in {stats.tables} tables</p>
          </div>
          <div>
            <p className="text-2xl font-semibold">{stats.logins}</p>
            <p className="text-muted-foreground">logins</p>
          </div>
          <div>
            <p className="text-2xl font-semibold">{stats.files.toLocaleString()}</p>
            <p className="text-muted-foreground">files, {size(stats.fileBytes)} (Cloudflare and Supabase)</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>1. Download the data</CardTitle>
          <CardDescription>One Excel workbook: a sheet for every table, plus a list of every stored file.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {backups.data && (
            <Done>
              Downloaded {when(backups.data.at)}
              {backups.data.by ? ` by ${backups.data.by}` : ""}
            </Done>
          )}
          <Button onClick={downloadData} disabled={exporting} variant={backups.data ? "outline" : "default"}>
            {exporting ? <Loader2 className="animate-spin" /> : <Download />}
            {exporting ? "Preparing the workbook…" : backups.data ? "Download again" : "Download data (.xlsx)"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>2. Download the files</CardTitle>
          <CardDescription>
            Photos, screenshots, audit files, newsletters and so on: {stats.files.toLocaleString()} files, {size(stats.fileBytes)}.
            Pick a folder on this computer and they&apos;re saved into it, sorted by where they were stored. Needs Chrome or
            Edge. If it stops, run it again into the same folder and it carries on.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {backups.files && !filesShort && (
            <Done>
              All {backups.files.total.toLocaleString()} files saved {when(backups.files.at)}
              {backups.files.by ? ` by ${backups.files.by}` : ""}
            </Done>
          )}
          {filesShort && (
            <p className="text-destructive text-sm">
              The last download saved {backups.files!.total.toLocaleString()} files, but there are {stats.files.toLocaleString()} now.
              Download again into the same folder to save the rest.
            </p>
          )}
          {progress && (
            <div className="space-y-1.5">
              <div className="bg-muted h-2 overflow-hidden rounded-full">
                <div
                  className="bg-primary h-full transition-all"
                  style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 100}%` }}
                />
              </div>
              <p className="text-muted-foreground text-xs">
                {progress.done} of {progress.total} files · {size(progress.bytes)} saved
                {progress.failed.length > 0 && <span className="text-destructive"> · {progress.failed.length} didn&apos;t save</span>}
              </p>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => downloadFiles()}
              disabled={downloading}
              variant={backups.files && !filesShort ? "outline" : "default"}
            >
              {downloading ? <Loader2 className="animate-spin" /> : <FolderDown />}
              {downloading ? "Saving files…" : backups.files ? "Download again" : "Choose a folder and download"}
            </Button>
            {!downloading && progress && progress.failed.length > 0 && (
              <Button variant="outline" onClick={() => downloadFiles(progress.failed)}>
                Try the {progress.failed.length} again
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="border-destructive/50">
        <CardHeader>
          <CardTitle className="text-destructive flex items-center gap-2">
            <TriangleAlert className="size-5" /> 3. Clear TEA for the new term
          </CardTitle>
          <CardDescription>This can&apos;t be undone. Your downloads from steps 1 and 2 are the only copy afterwards.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-1 font-medium">Deleted</p>
              <ul className="text-muted-foreground list-disc space-y-0.5 pl-5">
                <li>
                  {stats.logins - stats.loginsKept} logins: every Senior Manager, Junior Manager and Vice President, with their
                  profiles
                </li>
                <li>Teams, members, hierarchy, performance, engagement, audits, rewards, PDPs, strikes, applications</li>
                <li>Calendar, GB meetings, newsletters, notifications, activity log, game scores</li>
                <li>Every stored file in Cloudflare and Supabase that nothing kept still uses</li>
              </ul>
            </div>
            <div>
              <p className="mb-1 font-medium">Kept</p>
              <ul className="text-muted-foreground list-disc space-y-0.5 pl-5">
                <li>{stats.loginsKept} logins: Administrators, LCPs and PM Managers</li>
                <li>The departments</li>
                <li>Page visibility and app settings (standings go back to hidden)</li>
                {keepTemplates && <li>The reusable templates below</li>}
              </ul>
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border p-3">
            <Checkbox checked={keepTemplates} onCheckedChange={(v) => setKeepTemplates(!!v)} className="mt-0.5" />
            <span>
              <span className="font-medium">Keep reusable templates</span>
              <span className="text-muted-foreground block">
                RnR metrics and reward categories, org-wide performance parameters, PDP categories with their resources,
                tasks and certificate template, GB meeting and peer recognition questions, LEC phases, and the game word
                lists. Team-specific parameters are still deleted.
              </span>
            </span>
          </label>

          {!ready && (
            <p className="text-muted-foreground">
              Locked until both downloads above have been done in the last 24 hours.
            </p>
          )}
          <div className="space-y-1.5">
            <label htmlFor="confirm-phrase" className="font-medium">
              Type <span className="font-mono">{phrase}</span> to confirm
            </label>
            <Input
              id="confirm-phrase"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={!ready || resetting}
              autoComplete="off"
            />
          </div>
          <Button variant="destructive" onClick={reset} disabled={!canReset}>
            {resetting && <Loader2 className="animate-spin" />}
            {resetting ? "Clearing… don't close this page" : "Clear TEA for the new term"}
          </Button>

          {summary && (
            <div className="bg-muted/40 space-y-1 rounded-lg border p-3">
              <p className="font-medium">Done.</p>
              <p className="text-muted-foreground">
                {summary.rowsDeleted.toLocaleString()} records from {summary.tablesCleared} tables, {summary.loginsDeleted}{" "}
                logins and {summary.filesDeleted.toLocaleString()} files deleted. {summary.loginsKept} logins and{" "}
                {summary.filesKept} files kept.
              </p>
              {summary.filesFailed.length > 0 && (
                <p className="text-destructive">{summary.filesFailed.length} files couldn&apos;t be deleted. Use the button below.</p>
              )}
            </div>
          )}
          {lastReset && (
            <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
              <span>
                Last cleared {when(lastReset.at)}
                {lastReset.by ? ` by ${lastReset.by}` : ""}.
                {lastReset.filesFailed > 0 && ` ${lastReset.filesFailed} files were left behind.`}
              </span>
              {lastReset.filesFailed > 0 && (
                <Button size="sm" variant="outline" onClick={retry} disabled={retrying}>
                  {retrying && <Loader2 className="animate-spin" />} Delete the leftover files
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
