import JSZip from "jszip";

export async function readResponseWorkbook(file: File) {
  if (!file.name.toLowerCase().endsWith(".xlsx") || file.size > 10_000_000) {
    throw new Error("Choose an Excel .xlsx workbook up to 10 MB.");
  }
  const archive = await JSZip.loadAsync(await file.arrayBuffer());
  async function xml(path: string, optional = false) {
    const entry = archive.file(path);
    if (!entry && optional) return new Document();
    if (!entry) throw new Error("This workbook is missing a required Excel file.");
    const source = await entry.async("text");
    if (source.length > 24_000_000) throw new Error("This worksheet is too large.");
    const doc = new DOMParser().parseFromString(source, "application/xml");
    if (doc.querySelector("parsererror")) throw new Error("Could not read the Excel worksheet.");
    return doc;
  }
  const book = await xml("xl/workbook.xml");
  const relationships = await xml("xl/_rels/workbook.xml.rels");
  const strings = Array.from((await xml("xl/sharedStrings.xml", true)).getElementsByTagNameNS("*", "si"), (node) =>
    Array.from(node.getElementsByTagNameNS("*", "t"), (part) => part.textContent ?? "").join(""));
  const sheets = Array.from(book.getElementsByTagNameNS("*", "sheet"));
  const sheet = sheets.find((item) => item.getAttribute("name")?.trim().toLowerCase() === "responses")
    ?? sheets.find((item) => /^form responses/i.test(item.getAttribute("name") ?? "")) ?? sheets[0];
  const relationshipId = sheet?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
  const relationship = Array.from(relationships.getElementsByTagNameNS("*", "Relationship"))
    .find((item) => item.getAttribute("Id") === relationshipId);
  const target = relationship?.getAttribute("Target") ?? "";
  const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
  if (!/^xl\/worksheets\/[\w.-]+\.xml$/.test(path)) throw new Error("Could not locate the response worksheet.");
  const rows = Array.from((await xml(path)).getElementsByTagNameNS("*", "row"), (row) => {
    const cells = Array.from(row.getElementsByTagNameNS("*", "c"), (cell) => {
      const key = cell.getAttribute("r")?.match(/^[A-Z]+/)?.[0] ?? "";
      const type = cell.getAttribute("t");
      const value = cell.getElementsByTagNameNS("*", "v")[0]?.textContent ?? "";
      const raw = type === "s" ? (value === "" ? "" : strings[Number(value)] ?? "")
        : type === "inlineStr" ? Array.from(cell.getElementsByTagNameNS("*", "t"), (part) => part.textContent ?? "").join("") : value;
      return [key, raw.trim()] as const;
    });
    return Object.fromEntries(cells.filter(([, value]) => value));
  });
  const [headers, ...body] = rows.filter((row) => Object.keys(row).length > 0);
  if (!headers) throw new Error("The response worksheet is empty.");
  // Excel column references sort left to right by length, then letters.
  const columns = Object.entries(headers).sort(([a], [b]) => a.length - b.length || a.localeCompare(b));
  return { columns, body, sheet: sheet.getAttribute("name") ?? "Responses" };
}
