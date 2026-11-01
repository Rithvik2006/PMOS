"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { FileSpreadsheet, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { readSheetFile, findHeaderRow, type SheetData } from "@/lib/profile-import/read-sheet";
import {
  TARGET_OPTIONS,
  columnLabel,
  guessTarget,
  mapRow,
  targetFromValue,
  targetValue,
  type ColumnTarget,
  type MappedRow,
} from "@/lib/profile-import/fields";
import {
  applyProfileImport,
  previewManualMatch,
  previewProfileImport,
  type PersonOption,
  type PreviewRow,
} from "@/lib/actions/profile-import";

const selectClass =
  "border-input bg-background h-8 rounded-md border px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

type Decision = {
  personKey: string | null; // null = skip
  includeResigned: boolean;
  replaceEmail: boolean;
  replacePhone: boolean;
};

export function ProfileImporter() {
  const [pending, startTransition] = useTransition();
  const [fileName, setFileName] = useState("");
  const [sheets, setSheets] = useState<SheetData[]>([]);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [targets, setTargets] = useState<ColumnTarget[]>([]);
  const [preview, setPreview] = useState<{ rows: PreviewRow[]; people: PersonOption[]; mapped: Map<number, MappedRow> } | null>(null);
  const [decisions, setDecisions] = useState<Record<number, Decision>>({});
  const [result, setResult] = useState<{ updated: number; skipped: { rowNumber: number; reason: string }[] } | null>(null);

  const sheet = sheets[sheetIndex];
  const headerRow = sheet ? findHeaderRow(sheet.rows) : 0;
  const headers = useMemo(() => (sheet?.rows[headerRow] ?? []).map((h) => String(h ?? "")), [sheet, headerRow]);
  const dataRows = sheet ? sheet.rows.slice(headerRow + 1) : [];

  function chooseSheet(i: number, list = sheets) {
    setSheetIndex(i);
    const s = list[i];
    const h = (s?.rows[findHeaderRow(s.rows)] ?? []).map((x) => String(x ?? ""));
    setTargets(h.map((x) => guessTarget(x)));
    setPreview(null);
    setResult(null);
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    try {
      const list = await readSheetFile(file);
      if (list.length === 0) throw new Error("No sheets found in that file.");
      setFileName(file.name);
      setSheets(list);
      // Prefer the sheet that looks like an HR data sheet.
      const best = list.findIndex((s) => /hr|data|member/i.test(s.name) && (s.rows[findHeaderRow(s.rows)] ?? []).some((c) => /name/i.test(String(c))));
      chooseSheet(best >= 0 ? best : 0, list);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't read that file");
    }
  }

  function runPreview() {
    if (!targets.some((t) => t.kind === "name") && !targets.some((t) => t.kind === "email")) {
      toast.error("Map at least a name or an email column so rows can be matched.");
      return;
    }
    const mapped = dataRows
      .map((cells, i) => mapRow(headerRow + i + 2, headers, cells, targets))
      .filter((r) => r.name || r.emails.length);
    startTransition(async () => {
      try {
        const res = await previewProfileImport(mapped);
        setPreview({ ...res, mapped: new Map(mapped.map((r) => [r.rowNumber, r])) });
        setDecisions(
          Object.fromEntries(
            res.rows.map((r) => [
              r.rowNumber,
              { personKey: r.match && !r.duplicateOf ? r.match.key : null, includeResigned: false, replaceEmail: false, replacePhone: false },
            ]),
          ),
        );
        setResult(null);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't match the sheet");
      }
    });
  }

  function decide(rowNumber: number, patch: Partial<Decision>) {
    setDecisions((d) => ({ ...d, [rowNumber]: { ...d[rowNumber], ...patch } }));
  }

  function pickPerson(row: PreviewRow, key: string) {
    if (!preview) return;
    if (!key) {
      decide(row.rowNumber, { personKey: null });
      return;
    }
    startTransition(async () => {
      try {
        const updatedRow = await previewManualMatch(preview.mapped.get(row.rowNumber), key);
        setPreview((p) => (p ? { ...p, rows: p.rows.map((r) => (r.rowNumber === row.rowNumber ? updatedRow : r)) } : p));
        decide(row.rowNumber, { personKey: key });
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't match that person");
      }
    });
  }

  // What will actually be written.
  const toApply = (preview?.rows ?? []).filter((r) => {
    const d = decisions[r.rowNumber];
    return d?.personKey && r.match && !r.alreadyFilled && (!r.resigned || d.includeResigned);
  });

  function apply() {
    if (!preview || toApply.length === 0) return;
    if (!window.confirm(`Update ${toApply.length} profile${toApply.length === 1 ? "" : "s"} from ${fileName}?`)) return;
    startTransition(async () => {
      try {
        const res = await applyProfileImport(
          toApply.map((r) => {
            const d = decisions[r.rowNumber];
            return { row: preview.mapped.get(r.rowNumber)!, personKey: d.personKey!, replaceEmail: d.replaceEmail, replacePhone: d.replacePhone };
          }),
          `${fileName} · ${sheet?.name ?? ""}`,
        );
        setResult(res);
        toast.success(`Updated ${res.updated} profile${res.updated === 1 ? "" : "s"}`);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Import failed");
      }
    });
  }

  const rows = preview?.rows ?? [];
  const unmatched = rows.filter((r) => !r.match);
  const filled = rows.filter((r) => r.match && r.alreadyFilled);
  const duplicates = rows.filter((r) => r.match && r.duplicateOf);
  const resigned = rows.filter((r) => r.match && !r.alreadyFilled && !r.duplicateOf && r.resigned);
  const conflicted = rows.filter((r) => r.match && !r.alreadyFilled && !r.duplicateOf && r.conflicts.length > 0);
  const ready = rows.filter((r) => r.match && !r.alreadyFilled && !r.duplicateOf && !r.resigned);

  return (
    <div className="space-y-6">
      {/* 1. File */}
      <Card>
        <CardHeader>
          <CardTitle>1. Choose the sheet</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent">
            <Upload className="size-4" />
            {fileName ? "Choose another file" : "Upload .xlsx or .csv"}
            <input type="file" accept=".xlsx,.csv" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          {fileName && (
            <span className="flex items-center gap-1.5 text-sm">
              <FileSpreadsheet className="size-4 text-[#0F9D58]" />
              {fileName}
            </span>
          )}
          {sheets.length > 1 && (
            <select className={selectClass} value={sheetIndex} onChange={(e) => chooseSheet(Number(e.target.value))} aria-label="Sheet">
              {sheets.map((s, i) => (
                <option key={s.name + i} value={i}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          {sheet && (
            <span className="text-muted-foreground text-xs">
              Headers on row {headerRow + 1} · {dataRows.filter((r) => r.some((c) => String(c ?? "").trim())).length} rows
            </span>
          )}
        </CardContent>
      </Card>

      {/* 2. Columns */}
      {sheet && (
        <Card>
          <CardHeader>
            <CardTitle>2. Check where each column goes</CardTitle>
            <p className="text-muted-foreground text-sm">
              Matched from the headers — change any that are wrong. &quot;More details&quot; are visible to org managers and the
              person on their own Profile; &quot;Private&quot; only to org managers.
            </p>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y">
              {headers.map((h, i) =>
                h.trim() ? (
                  <div key={i} className="grid items-center gap-2 px-6 py-2 sm:grid-cols-[1fr_18rem]">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium" title={h}>
                        {columnLabel(h)}
                      </p>
                      <p className="text-muted-foreground truncate text-xs">
                        e.g. {String(dataRows.find((r) => String(r[i] ?? "").trim())?.[i] ?? "—").slice(0, 60)}
                      </p>
                    </div>
                    <select
                      className={selectClass}
                      value={targetValue(targets[i] ?? { kind: "ignore" })}
                      onChange={(e) => setTargets((t) => t.map((x, j) => (j === i ? targetFromValue(e.target.value) : x)))}
                      aria-label={`Where "${columnLabel(h)}" goes`}
                    >
                      {TARGET_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null,
              )}
            </div>
            <div className="border-t px-6 py-3">
              <Button onClick={runPreview} disabled={pending}>
                {pending && !preview ? "Matching…" : preview ? "Match again" : "Match people"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 3. Review */}
      {preview && (
        <Card>
          <CardHeader>
            <CardTitle>3. Review</CardTitle>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <Badge variant="success">{ready.length} ready</Badge>
              <Badge variant="warning">{unmatched.length} not matched</Badge>
              <Badge variant="warning">{resigned.length} resigned</Badge>
              <Badge variant="warning">{conflicted.length} with a different email/phone</Badge>
              <Badge variant="outline">{filled.length} already filled their profile — skipped</Badge>
              {duplicates.length > 0 && <Badge variant="outline">{duplicates.length} duplicate rows — skipped</Badge>}
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {unmatched.length > 0 && (
              <Section title="Not matched — pick the person, or skip">
                {unmatched.map((r) => (
                  <RowLine key={r.rowNumber} row={r}>
                    <PersonPicker
                      rowNumber={r.rowNumber}
                      value={decisions[r.rowNumber]?.personKey ?? ""}
                      suggestions={r.ambiguous}
                      people={preview.people}
                      onPick={(key) => pickPerson(r, key)}
                    />
                  </RowLine>
                ))}
              </Section>
            )}

            {resigned.length > 0 && (
              <Section title="Marked resigned in the sheet — import them?">
                {resigned.map((r) => (
                  <RowLine key={r.rowNumber} row={r}>
                    <Toggle
                      on={decisions[r.rowNumber]?.includeResigned ?? false}
                      onLabel="Import"
                      offLabel="Skip"
                      onChange={(v) => decide(r.rowNumber, { includeResigned: v })}
                    />
                  </RowLine>
                ))}
              </Section>
            )}

            {conflicted.length > 0 && (
              <Section title="The sheet has a different email or phone than TEA — keep or replace?">
                {conflicted.map((r) => (
                  <RowLine key={r.rowNumber} row={r}>
                    <div className="space-y-1.5">
                      {r.conflicts.map((c) => {
                        const key = c.field === "email" ? "replaceEmail" : "replacePhone";
                        const replace = decisions[r.rowNumber]?.[key] ?? false;
                        return (
                          <div key={c.field} className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="text-muted-foreground w-12 capitalize">{c.field}</span>
                            <span className={replace ? "line-through opacity-60" : "font-medium"}>{c.current}</span>
                            <span className="text-muted-foreground">→</span>
                            <span className={replace ? "font-medium" : "opacity-60"}>{c.incoming}</span>
                            <Toggle on={replace} onLabel="Replace" offLabel="Keep" onChange={(v) => decide(r.rowNumber, { [key]: v })} />
                          </div>
                        );
                      })}
                    </div>
                  </RowLine>
                ))}
              </Section>
            )}

            <Section title={`Will be updated (${toApply.length})`}>
              {toApply.length === 0 ? (
                <p className="text-muted-foreground text-sm">Nothing to update yet.</p>
              ) : (
                <ul className="divide-y rounded-md border text-sm">
                  {toApply.map((r) => (
                    <li key={r.rowNumber} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <span>
                        <span className="font-medium">{r.match!.name}</span>
                        <span className="text-muted-foreground text-xs">
                          {" "}
                          · {r.match!.roleLabel} · matched by {r.match!.how === "chosen" ? "you" : r.match!.how} · row {r.rowNumber}
                        </span>
                      </span>
                      <span className="text-muted-foreground text-xs">{r.willFill.join(", ") || "nothing new"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            {filled.length > 0 && (
              <details className="rounded-md border">
                <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
                  Skipped — already filled in their own profile ({filled.length})
                </summary>
                <ul className="text-muted-foreground divide-y border-t text-xs">
                  {filled.map((r) => (
                    <li key={r.rowNumber} className="px-3 py-1.5">
                      {r.match!.name} · {r.match!.roleLabel} · row {r.rowNumber}
                    </li>
                  ))}
                </ul>
              </details>
            )}

            <div className="flex items-center gap-3 border-t pt-4">
              <Button onClick={apply} disabled={pending || toApply.length === 0}>
                {pending ? "Working…" : `Apply to ${toApply.length} profile${toApply.length === 1 ? "" : "s"}`}
              </Button>
              <span className="text-muted-foreground text-xs">Nothing is saved until you apply. Every change is in the Activity Log.</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 4. Result */}
      {result && (
        <Card>
          <CardHeader>
            <CardTitle>Done — {result.updated} updated</CardTitle>
          </CardHeader>
          {result.skipped.length > 0 && (
            <CardContent>
              <p className="mb-1 text-sm font-medium">Not updated ({result.skipped.length})</p>
              <ul className="text-muted-foreground space-y-0.5 text-xs">
                {result.skipped.map((s, i) => (
                  <li key={i}>
                    Row {s.rowNumber}: {s.reason}
                  </li>
                ))}
              </ul>
            </CardContent>
          )}
        </Card>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function RowLine({ row, children }: { row: PreviewRow; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2">
      <div className="min-w-0">
        <p className="text-sm font-medium">
          {row.name || "(no name)"}
          {row.match && <span className="text-muted-foreground font-normal"> → {row.match.name}</span>}
        </p>
        <p className="text-muted-foreground text-xs">
          Row {row.rowNumber}
          {row.role && ` · ${row.role}`}
          {row.status && ` · ${row.status}`}
        </p>
      </div>
      {children}
    </div>
  );
}

function Toggle({ on, onLabel, offLabel, onChange }: { on: boolean; onLabel: string; offLabel: string; onChange: (v: boolean) => void }) {
  return (
    <div className="inline-flex overflow-hidden rounded-md border text-xs">
      <button type="button" onClick={() => onChange(false)} className={`px-2.5 py-1 ${!on ? "bg-primary text-primary-foreground" : ""}`}>
        {offLabel}
      </button>
      <button type="button" onClick={() => onChange(true)} className={`px-2.5 py-1 ${on ? "bg-primary text-primary-foreground" : ""}`}>
        {onLabel}
      </button>
    </div>
  );
}

const optionLabel = (p: PersonOption) =>
  [p.name, p.roleLabel, p.hasLogin ? null : "no login", p.active ? null : "left"].filter(Boolean).join(" · ");

// Everyone in TEA — Junior Managers with or without a login, Senior/PM
// Managers, VPs and the LCP, and people who have left — with a search box
// to narrow the list.
function PersonPicker({
  rowNumber,
  value,
  suggestions,
  people,
  onPick,
}: {
  rowNumber: number;
  value: string;
  suggestions: PersonOption[];
  people: PersonOption[];
  onPick: (key: string) => void;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? people.filter((p) => p.name.toLowerCase().includes(q)) : people;
  const groups: [string, PersonOption[]][] = [
    ["Junior Managers", shown.filter((p) => p.active && p.roleLabel === "Junior Manager")],
    ["Senior & PM Managers", shown.filter((p) => p.active && (p.roleLabel === "Senior Manager" || p.roleLabel === "PM Manager"))],
    ["VPs & LCP", shown.filter((p) => p.active && (p.roleLabel === "Vice President" || p.roleLabel === "LCP"))],
    ["Left / no longer active", shown.filter((p) => !p.active)],
  ];
  const selected = people.find((p) => p.key === value);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search name…"
        aria-label={`Search people for row ${rowNumber}`}
        className={`${selectClass} w-36`}
      />
      <select
        className={`${selectClass} max-w-72`}
        value={value}
        onChange={(e) => onPick(e.target.value)}
        aria-label={`Match row ${rowNumber}`}
      >
        <option value="">Skip this row</option>
        {selected && !shown.includes(selected) && <option value={selected.key}>{optionLabel(selected)}</option>}
        {suggestions.length > 0 && (
          <optgroup label="Possible matches">
            {suggestions.map((p) => (
              <option key={`s-${p.key}`} value={p.key}>
                {optionLabel(p)}
              </option>
            ))}
          </optgroup>
        )}
        {groups.map(([label, list]) =>
          list.length > 0 ? (
            <optgroup key={label} label={`${label} (${list.length})`}>
              {list.map((p) => (
                <option key={p.key} value={p.key}>
                  {optionLabel(p)}
                </option>
              ))}
            </optgroup>
          ) : null,
        )}
      </select>
      {q && <span className="text-muted-foreground text-xs">{shown.length} found</span>}
    </div>
  );
}
