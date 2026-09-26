"use client";

import { useMemo, useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CreateJmLoginDialog } from "@/app/(dashboard)/sm/team/team-member-dialogs";
import { ExcludeFromGrowthButton } from "./exclude-from-growth-button";
import { MoveMemberDialog } from "./move-member-dialog";
import { DeleteUserButton } from "./delete-user-button";
import { ResignUserButton, TerminateUserButton } from "./terminate-user-button";

const ALL = "__all__";

type JmWithoutLogin = {
  id: string;
  full_name: string;
  excluded: boolean;
  teamLeader: string | null;
  department: string | null;
};

const SORT_LABELS = {
  name: "Name",
  team_leader: "Senior Manager",
  department: "Department",
} as const;
type SortKey = keyof typeof SORT_LABELS;

export function JmsWithoutLoginTable({
  jms,
  teams,
}: {
  jms: JmWithoutLogin[];
  teams: { id: string; label: string }[];
}) {
  const [departmentFilter, setDepartmentFilter] = useState(ALL);
  const [teamLeaderFilter, setTeamLeaderFilter] = useState(ALL);
  const [sortBy, setSortBy] = useState<SortKey>("name");

  const departments = useMemo(
    () => [...new Set(jms.map((j) => j.department).filter((d): d is string => !!d))].sort(),
    [jms],
  );
  const teamLeaders = useMemo(
    () => [...new Set(jms.map((j) => j.teamLeader).filter((t): t is string => !!t))].sort(),
    [jms],
  );

  const visible = useMemo(() => {
    const filtered = jms.filter(
      (j) =>
        (departmentFilter === ALL || j.department === departmentFilter) &&
        (teamLeaderFilter === ALL || j.teamLeader === teamLeaderFilter),
    );
    const key = sortBy === "name" ? "full_name" : sortBy === "team_leader" ? "teamLeader" : "department";
    return [...filtered].sort((a, b) => (a[key] ?? "").localeCompare(b[key] ?? ""));
  }, [jms, departmentFilter, teamLeaderFilter, sortBy]);

  if (jms.length === 0) {
    return <p className="p-6 text-sm text-muted-foreground">Every active Junior Manager has a login.</p>;
  }

  return (
    <>
      <div className="flex flex-wrap gap-2 p-4 pt-0">
        <Select value={departmentFilter} onValueChange={(v) => v && setDepartmentFilter(v)}>
          <SelectTrigger className="w-52">
            <SelectValue>{(v: string | null) => (!v || v === ALL ? "All departments" : v)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All departments</SelectItem>
            {departments.map((d) => (
              <SelectItem key={d} value={d}>
                {d}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={teamLeaderFilter} onValueChange={(v) => v && setTeamLeaderFilter(v)}>
          <SelectTrigger className="w-52">
            <SelectValue>{(v: string | null) => (!v || v === ALL ? "All Senior Managers" : v)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All Senior Managers</SelectItem>
            {teamLeaders.map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sortBy} onValueChange={(v) => v && setSortBy(v as SortKey)}>
          <SelectTrigger className="w-52">
            <SelectValue>{(v: string | null) => `Sort by ${SORT_LABELS[(v ?? "name") as SortKey]}`}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
              <SelectItem key={k} value={k}>
                Sort by {SORT_LABELS[k]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {visible.length === 0 ? (
        <p className="p-6 text-sm text-muted-foreground">No Junior Managers match these filters.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Team Leader</TableHead>
              <TableHead>Department</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((jm) => (
              <TableRow key={jm.id}>
                <TableCell className="font-medium">{jm.full_name}</TableCell>
                <TableCell>{jm.teamLeader ?? "—"}</TableCell>
                <TableCell>{jm.department ?? "—"}</TableCell>
                <TableCell className="flex justify-end gap-1">
                  <CreateJmLoginDialog teamMemberId={jm.id} fullName={jm.full_name} />
                  <ExcludeFromGrowthButton id={jm.id} fullName={jm.full_name} excluded={jm.excluded} kind="member" />
                  <MoveMemberDialog teamMemberId={jm.id} fullName={jm.full_name} teams={teams} />
                  <ResignUserButton id={jm.id} fullName={jm.full_name} kind="member" />
                  <TerminateUserButton id={jm.id} fullName={jm.full_name} kind="member" />
                  <DeleteUserButton id={jm.id} fullName={jm.full_name} kind="member" />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
