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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { moveUserDepartment, moveJuniorManagerTeam } from "@/lib/actions/users";
import type { Tables } from "@/lib/types/database.types";

type TeamOption = { id: string; label: string };

export function MoveUserDialog({
  targetUser,
  departments,
  teams,
}: {
  targetUser: Pick<Tables<"users">, "id" | "full_name" | "role" | "department_id">;
  departments: Tables<"departments">[];
  teams: TeamOption[];
}) {
  const isJm = targetUser.role === "junior_manager";
  const [open, setOpen] = useState(false);
  const [departmentId, setDepartmentId] = useState(targetUser.department_id ?? "");
  const [teamId, setTeamId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();

  async function handleSubmit() {
    setIsSubmitting(true);
    try {
      if (isJm) {
        if (!teamId) return;
        await moveJuniorManagerTeam(targetUser.id, teamId);
      } else {
        if (!departmentId) return;
        await moveUserDepartment(targetUser.id, departmentId);
      }
      toast.success(`${targetUser.full_name} moved`);
      setOpen(false);
      setTeamId("");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to move user");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>Move</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Move {targetUser.full_name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {isJm ? (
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
                Their department follows their new team automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="text-sm font-medium">Department</label>
              <Select value={departmentId} onValueChange={(v) => v && setDepartmentId(v)}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a department">
                    {(v: string | null) => departments.find((d) => d.id === v)?.name ?? "Select a department"}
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
              {targetUser.role === "senior_manager" && (
                <p className="text-muted-foreground text-xs">
                  The team they lead moves with them.
                </p>
              )}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting || (isJm ? !teamId : !departmentId)}
          >
            {isSubmitting ? "Moving..." : "Move"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
