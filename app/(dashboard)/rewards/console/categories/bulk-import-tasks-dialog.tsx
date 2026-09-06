"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Papa from "papaparse";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { bulkImportRewardTasks } from "@/lib/actions/rewards";
import type { RewardTaskCsvRow, RewardTaskImportResult } from "@/lib/validation/rewards";

const REQUIRED_COLUMNS = ["name", "points_value"];

export function BulkImportTasksDialog() {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<RewardTaskCsvRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [results, setResults] = useState<RewardTaskImportResult[] | null>(null);
  const router = useRouter();

  function reset() {
    setRows([]);
    setFileName("");
    setParseError(null);
    setResults(null);
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setResults(null);
    setParseError(null);
    setFileName(file.name);

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (result) => {
        const headers = result.meta.fields ?? [];
        const missing = REQUIRED_COLUMNS.filter((c) => !headers.includes(c));
        if (missing.length > 0) {
          setParseError(`CSV is missing required column(s): ${missing.join(", ")}`);
          setRows([]);
          return;
        }
        setRows(
          result.data.map((r) => ({
            name: r.name ?? "",
            points_value: Number(r.points_value ?? 0),
            category: r.category ?? "",
          })),
        );
      },
      error: (err) => setParseError(err.message),
    });
  }

  async function handleImport() {
    setImporting(true);
    try {
      const outcome = await bulkImportRewardTasks(rows);
      setResults(outcome);
      const succeeded = outcome.filter((r) => r.status === "success").length;
      toast.success(`${succeeded} of ${outcome.length} task${outcome.length === 1 ? "" : "s"} added`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to import tasks");
    } finally {
      setImporting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger render={<Button variant="outline" />}>Bulk import</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Bulk import tasks</DialogTitle>
          <DialogDescription>
            CSV columns: <code>name, points_value, category (optional)</code>. Category must match
            an existing category name exactly.
          </DialogDescription>
        </DialogHeader>

        {!results && (
          <div className="space-y-4">
            <input type="file" accept=".csv" onChange={handleFile} className="text-sm" />
            {parseError && <p className="text-destructive text-sm">{parseError}</p>}
            {rows.length > 0 && !parseError && (
              <div className="space-y-2">
                <p className="text-muted-foreground text-sm">
                  {fileName} — {rows.length} row{rows.length === 1 ? "" : "s"} parsed
                </p>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Points</TableHead>
                      <TableHead>Category</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.slice(0, 5).map((r, i) => (
                      <TableRow key={i}>
                        <TableCell>{r.name}</TableCell>
                        <TableCell>{r.points_value}</TableCell>
                        <TableCell>{r.category}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {rows.length > 5 && <p className="text-muted-foreground text-xs">…and {rows.length - 5} more</p>}
              </div>
            )}
          </div>
        )}

        {results && (
          <div className="space-y-3">
            <p className="text-sm">
              {results.filter((r) => r.status === "success").length} succeeded ·{" "}
              {results.filter((r) => r.status === "error").length} failed
            </p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Row</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Error</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.map((r) => (
                  <TableRow key={r.row}>
                    <TableCell>{r.row}</TableCell>
                    <TableCell>{r.name}</TableCell>
                    <TableCell>
                      <Badge variant={r.status === "success" ? "success" : "destructive"}>{r.status}</Badge>
                    </TableCell>
                    <TableCell className="text-xs">{r.error_message}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <DialogFooter>
          {!results ? (
            <Button onClick={handleImport} disabled={rows.length === 0 || importing || !!parseError}>
              {importing ? "Importing..." : `Import ${rows.length || ""} task${rows.length === 1 ? "" : "s"}`}
            </Button>
          ) : (
            <Button onClick={() => setOpen(false)}>Done</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
