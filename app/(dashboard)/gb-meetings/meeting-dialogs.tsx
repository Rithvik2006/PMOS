"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createGbMeeting, deleteGbMeeting, updateGbMeetingDetails } from "@/lib/actions/gb-meetings";

function todayLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function NewGbMeetingDialog({ departments }: { departments: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [departmentId, setDepartmentId] = useState("");
  const [heldOn, setHeldOn] = useState(todayLocal());
  const [title, setTitle] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function handleCreate() {
    if (!departmentId) {
      toast.error("Choose a department");
      return;
    }
    setIsSaving(true);
    try {
      const meeting = await createGbMeeting({ department_id: departmentId, held_on: heldOn, title });
      toast.success("GB Meeting created");
      setOpen(false);
      router.push(`/gb-meetings/${meeting.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create meeting");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>New GBM</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New GB Meeting</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Department</Label>
            <Select value={departmentId} onValueChange={(v) => v && setDepartmentId(v)}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a department">
                  {(v: string | null) => (v ? (departments.find((d) => d.id === v)?.name ?? "Select a department") : "Select a department")}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {departments.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-muted-foreground text-xs">
              Every active Junior Manager in this department&apos;s teams is added to the attendance list.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="gbm-date">Date</Label>
            <Input id="gbm-date" type="date" value={heldOn} onChange={(e) => setHeldOn(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="gbm-title">Title (optional)</Label>
            <Input id="gbm-title" value={title} maxLength={200} placeholder="e.g. Mid-term GBM" onChange={(e) => setTitle(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleCreate} disabled={isSaving}>
            {isSaving ? "Creating..." : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EditGbMeetingDialog({
  meetingId,
  heldOn: initialHeldOn,
  title: initialTitle,
  notes: initialNotes,
}: {
  meetingId: string;
  heldOn: string;
  title: string | null;
  notes: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [heldOn, setHeldOn] = useState(initialHeldOn);
  const [title, setTitle] = useState(initialTitle ?? "");
  const [notes, setNotes] = useState(initialNotes ?? "");
  const [isSaving, setIsSaving] = useState(false);

  async function handleSave() {
    setIsSaving(true);
    try {
      await updateGbMeetingDetails(meetingId, { held_on: heldOn, title, notes });
      toast.success("Meeting updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update meeting");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm("Delete this GB Meeting with its attendance and all recorded answers? This can't be undone.")) return;
    setIsSaving(true);
    try {
      await deleteGbMeeting(meetingId);
      toast.success("Meeting deleted");
      router.push("/gb-meetings");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete meeting");
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>Edit details</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Meeting details</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="gbm-edit-date">Date</Label>
            <Input id="gbm-edit-date" type="date" value={heldOn} onChange={(e) => setHeldOn(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="gbm-edit-title">Title</Label>
            <Input id="gbm-edit-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="gbm-edit-notes">Notes</Label>
            <Textarea id="gbm-edit-notes" value={notes} maxLength={4000} rows={4} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <DialogFooter className="flex justify-between sm:justify-between">
          <Button variant="destructive" onClick={handleDelete} disabled={isSaving}>
            Delete meeting
          </Button>
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
