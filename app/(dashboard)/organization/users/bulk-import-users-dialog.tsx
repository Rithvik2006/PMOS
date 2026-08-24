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
import { bulkCreateUsers } from "@/lib/actions/users";
import { downloadCsv } from "@/lib/csv-export";
import type { BulkImportRow, BulkImportResult } from "@/lib/validation/user";

const REQUIRED_COLUMNS = ["full_name", "email", "role"];

function escapeCsvField(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export function BulkImportUsersDialog() {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<BulkImportRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [results, setResults] = useState<BulkImportResult[] | null>(null);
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
            full_name: r.full_name ?? "",
            email: r.email ?? "",
            role: r.role ?? "",
            department: r.department ?? "",
            phone: r.phone ?? "",
            reports_to_email: r.reports_to_email ?? "",
          })),
        );
      },
      error: (err) => setParseError(err.message),
    });
  }

  async function handleImport() {
    setImporting(true);
    try {
      const outcome = await bulkCreateUsers(rows);
      setResults(outcome);
      const succeeded = outcome.filter((r) => r.status === "success").length;
      toast.success(`${succeeded} of ${outcome.length} user${outcome.length === 1 ? "" : "s"} created`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to import users");
    } finally {
      setImporting(false);
    }
  }

  function handleDownloadCredentials() {
    if (!results) return;
    const lines = ["row,full_name,email,status,generated_password,error_message"];
    for (const r of results) {
      lines.push(
        [
          r.row,
          escapeCsvField(r.full_name),
          escapeCsvField(r.email),
          r.status,
          escapeCsvField(r.generated_password ?? ""),
          escapeCsvField(r.error_message ?? ""),
        ].join(","),
      );
    }
    downloadCsv("bulk-import-results.csv", lines.join("\n"));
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
          <DialogTitle>Bulk import users</DialogTitle>
          <DialogDescription>
            CSV columns: <code>full_name, email, role, department, phone (optional),
            reports_to_email (optional, Senior Manager only)</code>. Role must be Vice
            President, LCP, or Senior Manager — passwords are generated automatically and
            shown once after import.
          </DialogDescription>
        </DialogHeader>

        {!results && (
          <div className="space-y-4">
            <input
              type="file"
              accept=".csv"
              onChange={handleFile}
              className="text-sm"
            />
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
                      <TableHead>Email</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Department</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.slice(0, 5).map((r, i) => (
                      <TableRow key={i}>
                        <TableCell>{r.full_name}</TableCell>
                        <TableCell>{r.email}</TableCell>
                        <TableCell>{r.role}</TableCell>
                        <TableCell>{r.department}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {rows.length > 5 && (
                  <p className="text-muted-foreground text-xs">…and {rows.length - 5} more</p>
                )}
              </div>
            )}
          </div>
        )}

        {results && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm">
                {results.filter((r) => r.status === "success").length} succeeded ·{" "}
                {results.filter((r) => r.status === "error").length} failed
              </p>
              <Button variant="outline" size="sm" onClick={handleDownloadCredentials}>
                Download results CSV
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Row</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Password / Error</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.map((r) => (
                  <TableRow key={r.row}>
                    <TableCell>{r.row}</TableCell>
                    <TableCell>{r.full_name}</TableCell>
                    <TableCell>{r.email}</TableCell>
                    <TableCell>
                      <Badge variant={r.status === "success" ? "success" : "destructive"}>{r.status}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {r.status === "success" ? r.generated_password : r.error_message}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <p className="text-muted-foreground text-xs">
              Passwords are shown once, here, and not stored anywhere in plaintext — copy the
              CSV above before closing this dialog.
            </p>
          </div>
        )}

        <DialogFooter>
          {!results ? (
            <Button onClick={handleImport} disabled={rows.length === 0 || importing || !!parseError}>
              {importing ? "Importing..." : `Import ${rows.length || ""} user${rows.length === 1 ? "" : "s"}`}
            </Button>
          ) : (
            <Button onClick={() => setOpen(false)}>Done</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
