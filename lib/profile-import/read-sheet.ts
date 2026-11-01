// Reads an uploaded .xlsx or .csv in the browser into plain rows of text.
// Formulas come through as their last calculated value; numbers stay as
// Excel wrote them (dates as day counts, long phones as 9.87E9) and are
// cleaned up later by lib/profile-import/fields.ts.

import JSZip from "jszip";
import Papa from "papaparse";

export type SheetData = { name: string; rows: string[][] };

const decode = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&");

const colIndex = (ref: string) => [...ref.replace(/\d+/g, "")].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

export async function readSheetFile(file: File): Promise<SheetData[]> {
  if (/\.csv$/i.test(file.name)) {
    const text = await file.text();
    const parsed = Papa.parse<string[]>(text, { skipEmptyLines: false });
    return [{ name: file.name.replace(/\.csv$/i, ""), rows: parsed.data.map((r) => r.map((c) => String(c ?? ""))) }];
  }
  if (!/\.xlsx$/i.test(file.name)) throw new Error("Upload an Excel (.xlsx) or CSV file.");

  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const read = async (p: string) => (await zip.file(p)?.async("string")) ?? "";
  const workbook = await read("xl/workbook.xml");
  const rels = await read("xl/_rels/workbook.xml.rels");
  const sharedXml = await read("xl/sharedStrings.xml");
  const shared = [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    decode([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")),
  );

  const sheets: SheetData[] = [];
  for (const m of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const tag = m[0];
    const name = decode(/name="([^"]*)"/.exec(tag)?.[1] ?? "Sheet");
    const rid = /r:id="([^"]*)"/.exec(tag)?.[1];
    const relTag = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((r) => r[0]).find((r) => r.includes(`Id="${rid}"`));
    const target = relTag ? /Target="([^"]*)"/.exec(relTag)?.[1] : null;
    if (!target) continue;
    const xml = await read("xl/" + target.replace(/^\/?xl\//, ""));
    const rows: string[][] = [];
    for (const r of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
      const rowNumber = Number(/r="(\d+)"/.exec(r[1])?.[1] ?? rows.length + 1);
      const cells: string[] = [];
      for (const c of r[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = /r="([A-Z]+\d+)"/.exec(c[1])?.[1];
        if (!ref) continue;
        const type = /t="([^"]+)"/.exec(c[1])?.[1];
        const inner = c[2] ?? "";
        let v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
        if (type === "s" && v !== undefined) v = shared[Number(v)];
        else if (type === "inlineStr") v = [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("");
        if (v !== undefined) cells[colIndex(ref)] = type === "s" ? v : decode(v);
      }
      rows[rowNumber - 1] = Array.from(cells, (c) => c ?? "");
    }
    sheets.push({ name, rows: Array.from(rows, (r) => r ?? []) });
  }
  return sheets;
}

// The header row: the first of the top rows with several filled cells and
// something that looks like a name column (sheets often start with a title).
export function findHeaderRow(rows: string[][]): number {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const cells = rows[i] ?? [];
    const filled = cells.filter((c) => String(c).trim()).length;
    if (filled >= 3 && cells.some((c) => /name/i.test(String(c)))) return i;
  }
  return 0;
}
