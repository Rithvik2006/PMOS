"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const ALL = "__all__";

type Sm = {
  id: string;
  full_name: string;
  is_pm_manager: boolean;
  nickname: string | null;
  department: string | null;
  email: string;
  phone: string | null;
};

const SORT_LABELS = { name: "Name", department: "Department", nickname: "Nickname" } as const;
type SortKey = keyof typeof SORT_LABELS;

export function DirectoryTable({ sms, currentUserId }: { sms: Sm[]; currentUserId: string }) {
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState(ALL);
  const [sortBy, setSortBy] = useState<SortKey>("name");

  const departments = useMemo(
    () => [...new Set(sms.map((s) => s.department).filter((d): d is string => !!d))].sort(),
    [sms],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = sms.filter(
      (s) =>
        (department === ALL || s.department === department) &&
        (!q || [s.full_name, s.nickname, s.email, s.phone].some((v) => v?.toLowerCase().includes(q))),
    );
    const key = sortBy === "name" ? "full_name" : sortBy;
    return [...filtered].sort(
      (a, b) => (a[key] ?? "").localeCompare(b[key] ?? "") || a.full_name.localeCompare(b.full_name),
    );
  }, [sms, search, department, sortBy]);

  return (
    <>
      <div className="flex flex-wrap gap-2 p-4">
        <Input
          className="w-60"
          placeholder="Search name, nickname, email, phone"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select value={department} onValueChange={(v) => v && setDepartment(v)}>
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
        <Select value={sortBy} onValueChange={(v) => v && setSortBy(v as SortKey)}>
          <SelectTrigger className="w-44">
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
        <p className="p-6 pt-2 text-sm text-muted-foreground">No Senior Managers match these filters.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Nickname</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Phone</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((sm) => (
              <TableRow key={sm.id}>
                <TableCell className="font-medium">
                  {sm.full_name}
                  {sm.is_pm_manager && <span className="text-muted-foreground"> (PM Manager)</span>}
                  {sm.id === currentUserId && <span className="text-muted-foreground"> (you)</span>}
                </TableCell>
                <TableCell>{sm.nickname ?? "—"}</TableCell>
                <TableCell>{sm.department ?? "—"}</TableCell>
                <TableCell>{sm.email}</TableCell>
                <TableCell>{sm.phone ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
