import "server-only";
import JSZip from "jszip";
import { ListObjectsV2Command } from "@aws-sdk/client-s3";
import { createAdminClient } from "@/lib/supabase/admin";
import { r2Client, R2_PRIVATE_BUCKET, R2_PUBLIC_BUCKET } from "@/lib/r2-client";

// Backing for the New Term page (app/(dashboard)/organization/new-term):
// a full download of the app's data and files, then the reset. Uses the
// service role, so callers check the person is an Administrator first.

export const RESET_PHRASE = "DELETE ALL TEA DATA";
// A backup older than this has to be taken again before a reset.
export const BACKUP_FRESH_MS = 24 * 60 * 60 * 1000;

// Where a stored file lives: one of the two Cloudflare R2 buckets, or a
// Supabase Storage bucket ("supabase/<bucket>").
export type StoredFile = { source: string; key: string; size: number };

export function isFileSource(source: string): boolean {
  return source === "r2-public" || source === "r2-private" || /^supabase\/[\w.-]+$/.test(source);
}

export function r2BucketFor(source: string): string | null {
  if (source === "r2-public") return R2_PUBLIC_BUCKET;
  if (source === "r2-private") return R2_PRIVATE_BUCKET;
  return null;
}

async function listR2(source: "r2-public" | "r2-private"): Promise<StoredFile[]> {
  const files: StoredFile[] = [];
  let token: string | undefined;
  do {
    const res = await r2Client.send(new ListObjectsV2Command({ Bucket: r2BucketFor(source)!, ContinuationToken: token }));
    for (const o of res.Contents ?? []) if (o.Key) files.push({ source, key: o.Key, size: o.Size ?? 0 });
    token = res.NextContinuationToken;
  } while (token);
  return files;
}

// Every file the app holds, in Cloudflare R2 and in Supabase Storage.
export async function listStoredFiles(): Promise<StoredFile[]> {
  const admin = createAdminClient();
  const [pub, priv, { data, error }] = await Promise.all([
    listR2("r2-public"),
    listR2("r2-private"),
    admin.rpc("tea_storage_objects"),
  ]);
  if (error) throw new Error(error.message);
  const supabase = (data ?? []).map((o) => ({ source: `supabase/${o.bucket_id}`, key: o.name, size: Number(o.size) || 0 }));
  return [...pub, ...priv, ...supabase];
}

export type TableCount = { table_name: string; row_count: number };

export async function listTables(): Promise<TableCount[]> {
  const { data, error } = await createAdminClient().rpc("tea_export_tables");
  if (error) throw new Error(error.message);
  return (data ?? []).map((t) => ({ table_name: t.table_name, row_count: Number(t.row_count) }));
}

export type BackupStatus = {
  data: { at: string; by: string | null } | null;
  files: { at: string; by: string | null; total: number } | null;
};

// The most recent complete downloads, if they are recent enough to count.
export async function getBackupStatus(): Promise<BackupStatus> {
  const since = new Date(Date.now() - BACKUP_FRESH_MS).toISOString();
  const { data } = await createAdminClient()
    .from("term_reset_events")
    .select("kind, actor_name, details, created_at")
    .in("kind", ["data_export", "files_export"])
    .gte("created_at", since)
    .order("created_at", { ascending: false });
  const dataRow = (data ?? []).find((e) => e.kind === "data_export");
  const filesRow = (data ?? []).find((e) => e.kind === "files_export" && (e.details as { failed?: number }).failed === 0);
  return {
    data: dataRow ? { at: dataRow.created_at, by: dataRow.actor_name } : null,
    files: filesRow
      ? { at: filesRow.created_at, by: filesRow.actor_name, total: Number((filesRow.details as { total?: number }).total ?? 0) }
      : null,
  };
}

// ---------- Excel ----------

const MAX_CELL = 32_000;

function xml(text: string): string {
  return text
    // Characters an Excel sheet can't hold.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function column(index: number): string {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

function cell(ref: string, value: unknown, style = 0): string {
  const s = style ? ` s="${style}"` : "";
  if (value === null || value === undefined) return "";
  if (typeof value === "number" && Number.isFinite(value)) return `<c r="${ref}"${s}><v>${value}</v></c>`;
  if (typeof value === "boolean") return `<c r="${ref}"${s} t="b"><v>${value ? 1 : 0}</v></c>`;
  let text = typeof value === "string" ? value : JSON.stringify(value);
  if (text.length > MAX_CELL) text = text.slice(0, MAX_CELL) + " …(cut short: too long for one Excel cell)";
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xml(text)}</t></is></c>`;
}

export type Sheet = { name: string; columns: string[]; rows: unknown[][] };

function sheetXml(sheet: Sheet): string {
  const lines: string[] = [];
  const all = [sheet.columns, ...sheet.rows];
  all.forEach((row, r) => {
    const cells = row.map((v, c) => cell(`${column(c)}${r + 1}`, v, r === 0 ? 1 : 0)).join("");
    lines.push(`<row r="${r + 1}">${cells}</row>`);
  });
  const pane = sheet.columns.length
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${pane}<sheetData>${lines.join("")}</sheetData></worksheet>`;
}

// Sheet names: at most 31 characters, none of []:*?/\ and all different.
function sheetNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((raw) => {
    const base = raw.replace(/[[\]:*?/\\]/g, "_").slice(0, 31) || "Sheet";
    let name = base;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base.slice(0, 31 - String(i).length - 1)}~${i}`;
    used.add(name.toLowerCase());
    return name;
  });
}

export async function buildWorkbook(sheets: Sheet[]): Promise<Uint8Array> {
  const zip = new JSZip();
  const names = sheetNames(sheets.map((s) => s.name));
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
      .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
      .join("")}</Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  );
  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names
      .map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join("")}</sheets></workbook>`,
  );
  zip.file(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
      .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
      .join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  );
  zip.file(
    "xl/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  );
  sheets.forEach((s, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)));
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
}

// One sheet per table, after a contents sheet and a list of stored files.
export async function buildDataExport(): Promise<{ bytes: Uint8Array; tables: TableCount[]; files: number }> {
  const admin = createAdminClient();
  const [tables, files] = await Promise.all([listTables(), listStoredFiles()]);
  const tableSheets: Sheet[] = [];
  for (const t of tables) {
    const { data, error } = await admin.rpc("tea_export_table", { p_table: t.table_name });
    if (error) throw new Error(`${t.table_name}: ${error.message}`);
    const rows = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
    const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    tableSheets.push({ name: t.table_name, columns, rows: rows.map((r) => columns.map((c) => r[c])) });
  }
  const names = sheetNames(["Contents", "Files", ...tables.map((t) => t.table_name)]);
  const contents: Sheet = {
    name: "Contents",
    columns: ["Table", "Sheet", "Rows"],
    rows: tables.map((t, i) => [t.table_name, names[i + 2], t.row_count]),
  };
  const fileSheet: Sheet = {
    name: "Files",
    columns: ["Stored in", "File", "Size (bytes)"],
    rows: files.map((f) => [f.source, f.key, f.size]),
  };
  const bytes = await buildWorkbook([contents, fileSheet, ...tableSheets]);
  return { bytes, tables, files: files.length };
}
