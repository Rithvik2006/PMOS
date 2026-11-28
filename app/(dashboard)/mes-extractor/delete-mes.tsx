"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export function DeleteMes({ id, title }: { id: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/mes-extractor/data?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await response.text());
      // Reload the list from storage and leave the deleted report URL.
      window.location.replace("/mes-extractor");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete this MES.");
      setBusy(false);
    }
  }

  return <Dialog open={open} onOpenChange={(next) => {
    if (busy) return;
    setError("");
    setOpen(next);
  }}>
    <DialogTrigger render={<Button variant="destructive" />}>Delete MES</DialogTrigger>
    <DialogContent showCloseButton={!busy}>
      <DialogHeader>
        <DialogTitle>Delete {title}?</DialogTitle>
        <DialogDescription>This permanently deletes the saved responses and removes access to their reports in TEA. Downloaded copies stay wherever they were saved.</DialogDescription>
      </DialogHeader>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <DialogFooter>
        <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
        <Button variant="destructive" disabled={busy} onClick={remove}>{busy ? "Deleting…" : "Delete MES"}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
