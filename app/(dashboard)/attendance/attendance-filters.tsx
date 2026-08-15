"use client";

import { useRouter } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const VIEW_LABELS: Record<string, string> = {
  all: "All",
  sm: "Senior Managers only",
  jm: "Junior Managers only",
};

export function AttendanceFilters({
  departments,
  currentView,
  currentDepartment,
}: {
  departments: { id: string; name: string }[];
  currentView: string;
  currentDepartment: string;
}) {
  const router = useRouter();

  function navigate(view: string, department: string) {
    const params = new URLSearchParams();
    if (view !== "all") params.set("view", view);
    if (department !== "all") params.set("department", department);
    const qs = params.toString();
    router.push(qs ? `/attendance?${qs}` : "/attendance");
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Select value={currentView} onValueChange={(v) => v && navigate(v, currentDepartment)}>
        <SelectTrigger className="w-52">
          <SelectValue>{(value: string | null) => VIEW_LABELS[value ?? "all"] ?? "All"}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All</SelectItem>
          <SelectItem value="sm">Senior Managers only</SelectItem>
          <SelectItem value="jm">Junior Managers only</SelectItem>
        </SelectContent>
      </Select>
      {departments.length > 0 && (
        <Select value={currentDepartment} onValueChange={(v) => v && navigate(currentView, v)}>
          <SelectTrigger className="w-56">
            <SelectValue>
              {(value: string | null) =>
                value === "all" || !value
                  ? "All departments"
                  : (departments.find((d) => d.id === value)?.name ?? "All departments")
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All departments</SelectItem>
            {departments.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {d.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}
