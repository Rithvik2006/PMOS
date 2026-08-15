"use client";

import { useRouter } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ALL = "all";

export function DepartmentFilter({
  departments,
  current,
}: {
  departments: { id: string; name: string }[];
  current: string;
}) {
  const router = useRouter();

  return (
    <Select
      value={current}
      onValueChange={(value) => {
        if (!value) return;
        router.push(value === ALL ? "/analytics" : `/analytics?department=${value}`);
      }}
    >
      <SelectTrigger className="w-56">
        <SelectValue placeholder="All departments">
          {(value: string | null) =>
            value === ALL || !value ? "All departments" : (departments.find((d) => d.id === value)?.name ?? "All departments")
          }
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
