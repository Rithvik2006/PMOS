"use client";

import { useState } from "react";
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
import { getCascadeExportData } from "@/lib/actions/cascade-export";
import { cascadeDataToCsv, downloadCsv } from "@/lib/csv-export";

// Shared destructive-delete confirmation for Users and Departments: deleting
// either one now cascades to everything tied to it (attendance, PDPs,
// performance, audit history, activity log entries, etc. — see the
// cascade_delete_users_and_departments migration), so this dialog forces a
// pause, names what's about to be lost, and offers a CSV export of it all
// before the destructive action can be confirmed.
export function DeleteWithExportDialog({
  entityType,
  id,
  label,
  onConfirmDelete,
  triggerLabel = "Delete",
}: {
  entityType: "users" | "departments" | "team_members";
  id: string;
  label: string;
  onConfirmDelete: () => Promise<void>;
  triggerLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleExport() {
    setExporting(true);
    try {
      const data = await getCascadeExportData(entityType, id);
      const csv = cascadeDataToCsv(data);
      const safeName = label.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
      downloadCsv(`${entityType}-${safeName}-related-records.csv`, csv);
      toast.success("Export downloaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to export related records");
    } finally {
      setExporting(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await onConfirmDelete();
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="destructive" size="sm" />}>{triggerLabel}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Permanently delete {label}?</DialogTitle>
          <DialogDescription>
            This deletes {label} and everything tied to them — attendance, PDPs, performance
            records, audit history, activity log entries, and more — permanently. This cannot be
            undone. Export a copy of everything that will be deleted before you proceed.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={handleExport} disabled={exporting || deleting}>
            {exporting ? "Exporting..." : "Export CSV"}
          </Button>
          <Button variant="destructive" onClick={handleDelete} disabled={deleting || exporting}>
            {deleting ? "Deleting..." : "Delete permanently"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
