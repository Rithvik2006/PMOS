"use client";

import { useRouter } from "next/navigation";
import { mesReportPath } from "@/lib/mes/links";
import type { MesDirectory } from "@/lib/mes/model";

export function ReportFilters({ importId, scope, named, canName, directory }: {
  importId: string;
  scope: string;
  named: boolean;
  canName: boolean;
  directory: MesDirectory;
}) {
  const router = useRouter();
  function go(scope: string, names: boolean) {
    router.push(mesReportPath(importId, scope, names));
  }
  return <div className="flex flex-wrap items-end gap-4">
    <label className="grid gap-1 text-sm">Report scope
      <select className="bg-background rounded-md border p-2" value={scope} onChange={(event) => go(event.target.value, named)}>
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
      <input type="checkbox" checked={named} onChange={(event) => go(scope, event.target.checked)} /> Include respondent names
    </label>}
  </div>;
}
