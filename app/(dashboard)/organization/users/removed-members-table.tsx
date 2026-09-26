"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { reactivateTeamMember } from "@/lib/actions/users";
import { DeleteUserButton } from "./delete-user-button";
import { ExcludeFromGrowthButton } from "./exclude-from-growth-button";
import { ResignUserButton, TerminateUserButton } from "./terminate-user-button";

type RemovedMember = {
  id: string;
  full_name: string;
  teamLeader: string | null;
  department: string | null;
  leftAt: string | null;
  excluded: boolean;
  // "none": no login. "active": login still works (their SM took them off
  // the roster). "disabled": login disabled, managed from the Users table.
  login: "none" | "active" | "disabled";
};

function ReactivateButton({ id, fullName }: { id: string; fullName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await reactivateTeamMember(id);
          toast.success(`${fullName} reactivated`);
          router.refresh();
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Failed to reactivate");
        } finally {
          setBusy(false);
        }
      }}
    >
      Reactivate
    </Button>
  );
}

export function RemovedMembersTable({ members }: { members: RemovedMember[] }) {
  if (members.length === 0) {
    return <p className="text-muted-foreground p-6 text-sm">No one has been removed from a team.</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Team Leader</TableHead>
          <TableHead>Department</TableHead>
          <TableHead>Removed on</TableHead>
          <TableHead className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {members.map((m) => (
          <TableRow key={m.id}>
            <TableCell className="font-medium">
              {m.full_name}
              {m.excluded && (
                <Badge variant="outline" className="ml-1.5">
                  Not counted
                </Badge>
              )}
              {m.login !== "none" && (
                <Badge variant="secondary" className="ml-1.5">
                  Has login
                </Badge>
              )}
            </TableCell>
            <TableCell>{m.teamLeader ?? "—"}</TableCell>
            <TableCell>{m.department ?? "—"}</TableCell>
            <TableCell className="text-muted-foreground">{m.leftAt ?? "—"}</TableCell>
            <TableCell className="flex justify-end gap-1">
              {m.login === "disabled" ? (
                <span className="text-muted-foreground text-xs">Login disabled. Restore from the Users table.</span>
              ) : (
                <ReactivateButton id={m.id} fullName={m.full_name} />
              )}
              {m.login === "none" && (
                <>
                  <ExcludeFromGrowthButton id={m.id} fullName={m.full_name} excluded={m.excluded} kind="member" />
                  <ResignUserButton id={m.id} fullName={m.full_name} kind="member" />
                  <TerminateUserButton id={m.id} fullName={m.full_name} kind="member" />
                  <DeleteUserButton id={m.id} fullName={m.full_name} kind="member" />
                </>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
