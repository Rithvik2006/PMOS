"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { moveTeamMember } from "@/lib/actions/users";

type TeamOption = { id: string; label: string };

export function MoveMemberDialog({
  teamMemberId,
  fullName,
  teams,
}: {
  teamMemberId: string;
  fullName: string;
  teams: TeamOption[];
}) {
  const [open, setOpen] = useState(false);
  const [teamId, setTeamId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();

  async function handleSubmit() {
    if (!teamId) return;
    setIsSubmitting(true);
    try {
      await moveTeamMember(teamMemberId, teamId);
      toast.success(`${fullName} moved`);
      setOpen(false);
      setTeamId("");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to move Junior Manager");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>Move</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Move {fullName}</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <label className="text-sm font-medium">Team</label>
          <Select value={teamId} onValueChange={(v) => v && setTeamId(v)}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select a team">
                {(v: string | null) => teams.find((t) => t.id === v)?.label ?? "Select a team"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {teams.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-muted-foreground text-xs">
            Their past meetings and attendance move with them.
          </p>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={isSubmitting || !teamId}>
            {isSubmitting ? "Moving..." : "Move"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
