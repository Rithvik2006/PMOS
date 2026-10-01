"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { updateRewardEntry } from "@/lib/actions/rewards";
import { formatPeriod } from "@/lib/period";

// Fix an already-awarded points entry for a Senior Manager: the points
// (negative for a deduction), the note, and the month it counts in.
export function EditEntryDialog({
  id,
  subjectName,
  points,
  note,
  period,
  notifiesSubject,
}: {
  id: string;
  subjectName: string;
  points: number;
  note: string | null;
  period: string;
  // True for Senior Manager entries (they get a notification if points change).
  notifiesSubject: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pointsText, setPointsText] = useState(String(points));
  const [noteText, setNoteText] = useState(note ?? "");
  const [periodValue, setPeriodValue] = useState(period);
  const [isPending, setIsPending] = useState(false);

  function reset() {
    setPointsText(String(points));
    setNoteText(note ?? "");
    setPeriodValue(period);
  }

  async function handleSave() {
    setIsPending(true);
    const { error } = await updateRewardEntry(id, {
      points: Number(pointsText),
      note: noteText,
      period: periodValue,
    });
    setIsPending(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success("Entry updated");
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) reset();
      }}
    >
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Edit</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit points entry</DialogTitle>
          <DialogDescription>
            {subjectName} — currently {points >= 0 ? "+" : ""}
            {points} in {formatPeriod(period)}.{notifiesSubject && " They'll be notified if the points change."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Points</label>
            <Input type="number" step="1" value={pointsText} onChange={(e) => setPointsText(e.target.value)} />
            <p className="text-muted-foreground text-xs">The final amount for this entry. Use a negative number for a deduction.</p>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">What / why</label>
            <Input value={noteText} maxLength={500} onChange={(e) => setNoteText(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Month</label>
            <Input
              type="month"
              value={periodValue.slice(0, 7)}
              onChange={(e) => e.target.value && setPeriodValue(`${e.target.value}-01`)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleSave} disabled={isPending || pointsText.trim() === ""}>
            {isPending ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
