"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { reactivateTeamMember, setUserActive } from "@/lib/actions/users";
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
  // the roster). "disabled": their login is disabled too.
  login: "none" | "active" | "disabled";
  loginUserId: string | null;
  separationType: "resigned" | "terminated" | null;
};

// A disabled login is re-enabled (which also puts the roster row back);
// otherwise just the roster row is reactivated.
function ReactivateButton({ id, userId, fullName }: { id: string; userId: string | null; fullName: string }) {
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
          if (userId) await setUserActive(userId, true);
          else await reactivateTeamMember(id);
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
              {m.separationType && (
                <Badge variant="destructive" className="ml-1.5">
                  {m.separationType === "terminated" ? "Terminated" : "Resigned"}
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
              <ReactivateButton
                id={m.id}
                userId={m.login === "disabled" ? m.loginUserId : null}
                fullName={m.full_name}
              />
              <ExcludeFromGrowthButton
                id={m.loginUserId ?? m.id}
                fullName={m.full_name}
                excluded={m.excluded}
                kind={m.loginUserId ? "user" : "member"}
              />
              <ResignUserButton
                id={m.loginUserId ?? m.id}
                fullName={m.full_name}
                kind={m.loginUserId ? "user" : "member"}
              />
              <TerminateUserButton
                id={m.loginUserId ?? m.id}
                fullName={m.full_name}
                kind={m.loginUserId ? "user" : "member"}
              />
              <DeleteUserButton id={m.id} fullName={m.full_name} kind="member" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
