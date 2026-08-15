"use client";

function csvEscape(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

// Long-format CSV: one row per record, with its full column set serialized
// as JSON — record shapes vary wildly across the dozens of tables a cascade
// delete can touch, so a single flat table per row (rather than one sheet
// per table) is the simplest format that stays complete and reviewable.
export function cascadeDataToCsv(data: Record<string, Record<string, unknown>[]>): string {
  const lines = ["table,record_id,record"];
  for (const [table, rows] of Object.entries(data)) {
    for (const row of rows) {
      const id = typeof row.id === "string" ? row.id : "";
      lines.push(`${csvEscape(table)},${csvEscape(id)},${csvEscape(JSON.stringify(row))}`);
    }
  }
  return lines.join("\n");
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
