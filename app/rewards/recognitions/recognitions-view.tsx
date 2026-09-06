"use client";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { MemberRow } from "../_components/member-row";
import type { LeaderboardMember } from "@/lib/rewards-public-data";

// Local-only toggle (no URL round trip needed — both views render the same
// already-filtered `members` list, just grouped differently) between one
// flat overall ranking and a per-department breakdown.
export function RecognitionsView({ members }: { members: LeaderboardMember[] }) {
  const top1 = members[0];

  const byDepartment = new Map<string, LeaderboardMember[]>();
  for (const m of members) {
    const key = m.department_name ?? "No department";
    if (!byDepartment.has(key)) byDepartment.set(key, []);
    byDepartment.get(key)!.push(m);
  }
  const departmentGroups = [...byDepartment.entries()].sort((a, b) => b[1].length - a[1].length);

  return (
    <Tabs defaultValue="overall">
      <TabsList>
        <TabsTrigger value="overall">Overall</TabsTrigger>
        <TabsTrigger value="department">By Department</TabsTrigger>
      </TabsList>

      <TabsContent value="overall" className="space-y-4 pt-4">
        {members.length === 0 ? (
          <p className="text-muted-foreground p-6 text-center text-sm">No points recorded for this period yet.</p>
        ) : (
          <>
            <div className="flex flex-col items-center gap-3 py-2">
              <MemberRow
                rank={1}
                name={top1.full_name}
                subtitle={top1.department_name ?? "—"}
                points={top1.total_points}
                photoUrl={top1.photo_url}
                size="lg"
              />
              <span className="rounded bg-amber-500 px-6 py-1 text-sm font-semibold text-white">#1</span>
            </div>
            <div className="space-y-2">
              {members.slice(0, 30).map((m, i) => (
                <MemberRow
                  key={m.id}
                  rank={i + 1}
                  name={m.full_name}
                  subtitle={m.department_name ?? "—"}
                  points={m.total_points}
                  photoUrl={m.photo_url}
                />
              ))}
            </div>
          </>
        )}
      </TabsContent>

      <TabsContent value="department" className="space-y-6 pt-4">
        {departmentGroups.length === 0 ? (
          <p className="text-muted-foreground p-6 text-center text-sm">No points recorded for this period yet.</p>
        ) : (
          departmentGroups.map(([department, group]) => (
            <div key={department} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h3 className="font-medium">🎗️ {department}</h3>
                <span className="text-muted-foreground text-xs">
                  {group.length} recognised
                </span>
              </div>
              {group.map((m, i) => (
                <MemberRow
                  key={m.id}
                  rank={i + 1}
                  name={m.full_name}
                  subtitle={department}
                  points={m.total_points}
                  photoUrl={m.photo_url}
                />
              ))}
            </div>
          ))
        )}
      </TabsContent>
    </Tabs>
  );
}
