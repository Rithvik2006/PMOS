"use client";

import { useRouter } from "next/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const ALL = "all";

export function DepartmentFilter({
  departments,
  current,
}: {
  departments: { id: string; name: string }[];
  current: string | null;
}) {
  const router = useRouter();
  return (
    <Select
      value={current ?? ALL}
      onValueChange={(v) => router.push(v && v !== ALL ? `/gb-meetings?department=${v}` : "/gb-meetings")}
    >
      <SelectTrigger className="w-64">
        <SelectValue>
          {(v: string | null) => (v && v !== ALL ? (departments.find((d) => d.id === v)?.name ?? "Department") : "All departments")}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All departments</SelectItem>
        {departments.map((d) => (
          <SelectItem key={d.id} value={d.id}>
            {d.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
