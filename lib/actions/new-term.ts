"use server";

import { revalidatePath } from "next/cache";
import { DeleteObjectsCommand } from "@aws-sdk/client-s3";
import { requireRole } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { r2Client } from "@/lib/r2-client";
import { getBackupStatus, listStoredFiles, r2BucketFor, RESET_PHRASE, type StoredFile } from "@/lib/new-term";

// The New Term page's actions. Administrators only.

// Called by the page once every stored file has been saved to the
// Administrator's computer.
export async function recordFilesBackup(total: number, failed: number): Promise<{ ok: boolean }> {
  const user = await requireRole("administrator");
  if (!Number.isInteger(total) || !Number.isInteger(failed) || total < 0 || failed < 0) return { ok: false };
  await createAdminClient()
    .from("term_reset_events")
    .insert({ kind: "files_export", actor_id: user.id, actor_name: user.full_name, details: { total, failed } });
  revalidatePath("/organization/new-term");
  return { ok: true };
}

export type ResetSummary = {
  rowsDeleted: number;
  tablesCleared: number;
  loginsDeleted: number;
  loginsKept: number;
  filesDeleted: number;
  filesKept: number;
  filesFailed: string[];
};

async function deleteFiles(files: StoredFile[]): Promise<string[]> {
  const admin = createAdminClient();
  const failed: string[] = [];
  const bySource = new Map<string, string[]>();
  for (const f of files) bySource.set(f.source, [...(bySource.get(f.source) ?? []), f.key]);
  for (const [source, keys] of bySource) {
    const bucket = r2BucketFor(source);
    const size = bucket ? 1000 : 100;
    for (let i = 0; i < keys.length; i += size) {
      const batch = keys.slice(i, i + size);
      try {
        if (bucket) {
          const res = await r2Client.send(
            new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true } }),
          );
          for (const e of res.Errors ?? []) failed.push(`${source}/${e.Key}`);
        } else {
          const { error } = await admin.storage.from(source.slice("supabase/".length)).remove(batch);
          if (error) failed.push(...batch.map((k) => `${source}/${k}`));
        }
      } catch {
        failed.push(...batch.map((k) => `${source}/${k}`));
      }
    }
  }
  return failed;
}

// Clears the term: every table's rows except what the new term starts
// from, every login except Administrators, LCPs and PM Managers, and every
// stored file nothing kept still points at. Needs both downloads from the
// last 24 hours and the confirmation phrase typed out.
export async function resetForNewTerm(input: {
  keepTemplates: boolean;
  phrase: string;
}): Promise<{ ok: true; summary: ResetSummary } | { ok: false; error: string }> {
  const user = await requireRole("administrator");
  if (input.phrase.trim() !== RESET_PHRASE) return { ok: false, error: `Type ${RESET_PHRASE} to confirm.` };

  const backups = await getBackupStatus();
  if (!backups.data) return { ok: false, error: "Download the data workbook first (it counts for 24 hours)." };
  if (!backups.files) return { ok: false, error: "Download all the files first (it counts for 24 hours)." };

  const admin = createAdminClient();
  const files = await listStoredFiles();
  if (backups.files.total < files.length) {
    return {
      ok: false,
      error: `The files download saved ${backups.files.total} files, but there are ${files.length} now. Download the files again.`,
    };
  }

  const { data: result, error } = await admin.rpc("tea_new_term_reset", {
    p_actor: user.id,
    p_keep_templates: !!input.keepTemplates,
  });
  if (error) return { ok: false, error: `Nothing was deleted: ${error.message}` };
  const res = result as { rows_deleted: Record<string, number>; logins_deleted: number; logins_kept: number };

  // A file stays only if something kept still mentions it (a kept
  // Administrator's photo, a kept certificate template, and so on).
  const { data: keptText } = await admin.rpc("tea_kept_text");
  const text = keptText ?? "";
  const doomed = files.filter((f) => !text.includes(f.key));
  const filesFailed = await deleteFiles(doomed);

  const summary: ResetSummary = {
    rowsDeleted: Object.values(res.rows_deleted ?? {}).reduce((n, v) => n + Number(v), 0),
    tablesCleared: Object.keys(res.rows_deleted ?? {}).length,
    loginsDeleted: res.logins_deleted,
    loginsKept: res.logins_kept,
    filesDeleted: doomed.length - filesFailed.length,
    filesKept: files.length - doomed.length,
    filesFailed,
  };
  await admin.from("term_reset_events").insert({
    kind: "reset",
    actor_id: user.id,
    actor_name: user.full_name,
    details: { ...summary, filesFailed: filesFailed.slice(0, 200), templatesKept: !!input.keepTemplates, tables: res.rows_deleted },
  });
  revalidatePath("/", "layout");
  return { ok: true, summary };
}

function parseFileRef(ref: string): StoredFile | null {
  for (const source of ["r2-public", "r2-private"]) {
    if (ref.startsWith(`${source}/`)) return { source, key: ref.slice(source.length + 1), size: 0 };
  }
  const m = /^(supabase\/[\w.-]+)\/(.+)$/.exec(ref);
  return m ? { source: m[1], key: m[2], size: 0 } : null;
}

// Tries again to delete the files the last reset couldn't remove (only
// those, so nothing uploaded since is touched).
export async function retryFileCleanup(): Promise<{ ok: true; deleted: number; failed: string[] } | { ok: false; error: string }> {
  const user = await requireRole("administrator");
  const admin = createAdminClient();
  const { data: last } = await admin
    .from("term_reset_events")
    .select("details")
    .eq("kind", "reset")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const refs = ((last?.details as { filesFailed?: string[] } | undefined)?.filesFailed ?? []).map(parseFileRef);
  const files = refs.filter((f): f is StoredFile => !!f);
  if (files.length === 0) return { ok: false, error: "There are no files left over from the last reset." };
  const failed = await deleteFiles(files);
  await admin.from("term_reset_events").insert({
    kind: "reset",
    actor_id: user.id,
    actor_name: user.full_name,
    details: { retry: true, filesDeleted: files.length - failed.length, filesFailed: failed },
  });
  revalidatePath("/organization/new-term");
  return { ok: true, deleted: files.length - failed.length, failed };
}
