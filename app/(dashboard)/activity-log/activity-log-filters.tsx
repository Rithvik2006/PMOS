"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ALL = "__all__";

export function ActivityLogFilters({ modules }: { modules: string[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentModule = searchParams.get("module") ?? ALL;

  function setModule(value: string | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (!value || value === ALL) params.delete("module");
    else params.set("module", value);
    params.delete("page");
    router.push(`/activity-log?${params.toString()}`);
  }

  return (
    <Select value={currentModule} onValueChange={setModule}>
      <SelectTrigger className="w-56">
        <SelectValue placeholder="All modules">
          {(value: string | null) => (value && value !== ALL ? humanize(value) : "All modules")}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All modules</SelectItem>
        {modules.map((m) => (
          <SelectItem key={m} value={m}>
            {humanize(m)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function humanize(key: string) {
  return key
    .split("_")
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join(" ");
}
