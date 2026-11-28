"use client";

import { useRouter } from "next/navigation";
import type { MesDirectory } from "@/lib/mes/model";

export function ReportFilters({ imports, current, scope, named, canName, directory }: {
  imports: { id: string; label: string }[];
  current: string;
  scope: string;
  named: boolean;
  canName: boolean;
  directory: MesDirectory;
}) {
  const router = useRouter();
  function go(id: string, scope: string, names: boolean) {
    router.push(`/mes-extractor?${new URLSearchParams({ id, scope, ...(names ? { names: "1" } : {}) })}`);
  }
  return <div className="flex flex-wrap items-end gap-4">
    <label className="grid gap-1 text-sm">Survey import
      <select className="bg-background rounded-md border p-2" value={current} onChange={(event) => go(event.target.value, "all", false)}>
        {imports.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        {!imports.some((item) => item.id === current) && <option value={current}>Earlier import</option>}
      </select>
    </label>
    <label className="grid gap-1 text-sm">Report scope
      <select className="bg-background rounded-md border p-2" value={scope} onChange={(event) => go(current, event.target.value, named)}>
        <option value="all">Entire local committee</option>
        <optgroup label="Departments">
          {directory.departments.map((item) => <option key={item.id} value={`department:${item.id}`}>{item.label}</option>)}
        </optgroup>
        <optgroup label="Teams">
          {directory.teams.map((item) => <option key={item.id} value={`team:${item.id}`}>{item.label} ({directory.departments.find((d) => d.id === item.department)?.label})</option>)}
        </optgroup>
      </select>
    </label>
    {canName && <label className="flex items-center gap-2 py-2 text-sm">
      <input type="checkbox" checked={named} onChange={(event) => go(current, scope, event.target.checked)} /> Include respondent names
    </label>}
  </div>;
}
