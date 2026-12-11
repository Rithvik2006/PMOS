import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatIST } from "@/lib/date";
import type { PreviewRow } from "@/lib/audit-module-preview";

type PerformanceRow = NonNullable<PreviewRow["performance"]> & { updatedAt: string };
const weekFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

function formatUpdate(updatedAt: string) {
  return formatIST(updatedAt, { dateStyle: "short", timeStyle: "short" });
}

export function PerformancePreview({ rows }: { rows: PreviewRow[] }) {
  const members = new Map<string, { name: string; weeks: Map<string, PerformanceRow[]> }>();
  for (const { performance, updatedAt } of rows) {
    if (!performance) continue;
    const { memberId, memberName, week } = performance;
    let member = members.get(memberId);
    if (!member) {
      member = { name: memberName, weeks: new Map() };
      members.set(memberId, member);
    }
    const period = performance.kind === "target" && performance.monthly ? `${week}-month` : week;
    const weekRows = member.weeks.get(period) ?? [];
    weekRows.push({ ...performance, updatedAt });
    member.weeks.set(period, weekRows);
  }

  return (
    <div className="space-y-3">
      {[...members].map(([id, member], index) => (
        <details key={id} open={index === 0} className="rounded-lg border">
          <summary className="bg-muted/45 cursor-pointer rounded-t-lg px-3 py-2.5 font-semibold">
            {member.name}
            <span className="text-muted-foreground ml-2 text-xs font-normal">{member.weeks.size} {member.weeks.size === 1 ? "period" : "periods"}</span>
          </summary>
          <div className="divide-y px-3">
            {[...member.weeks].sort(([a], [b]) => b.localeCompare(a)).map(([week, entries]) => {
              const targets = entries.filter((row) => row.kind === "target");
              const tasks = entries.filter((row) => row.kind === "task");
              return (
                <section key={week} className="space-y-3 py-3">
                  <h3 className="text-sm font-semibold">{week.endsWith("-month") ? monthFormat.format(new Date(week.slice(0, 10))) : `Week of ${weekFormat.format(new Date(week))}`}</h3>
                  {targets.length > 0 && <div className="overflow-hidden rounded-md border">
                    <h4 className="bg-muted/40 border-b px-3 py-2 text-xs font-semibold">Target vs Achieved</h4>
                    <Table>
                      <TableHeader><TableRow>
                        <TableHead>Activity</TableHead><TableHead className="text-right">Target</TableHead>
                        <TableHead className="text-right">Achieved</TableHead><TableHead className="hidden text-right sm:table-cell">Updated</TableHead>
                      </TableRow></TableHeader>
                      <TableBody>
                        {targets.map((row, i) => <TableRow key={i}>
                          <TableCell className="wrap-anywhere whitespace-normal">
                            {row.activity}
                            <span className="text-muted-foreground mt-1 block text-xs sm:hidden">Updated {formatUpdate(row.updatedAt)}</span>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{row.target ?? "—"}</TableCell>
                          <TableCell className="text-right tabular-nums">{row.achieved ?? "—"}</TableCell>
                          <TableCell className="text-muted-foreground hidden text-right text-xs sm:table-cell">{formatUpdate(row.updatedAt)}</TableCell>
                        </TableRow>)}
                      </TableBody>
                    </Table>
                  </div>}
                  {tasks.length > 0 && <div className="overflow-hidden rounded-md border">
                    <h4 className="bg-muted/40 border-b px-3 py-2 text-xs font-semibold">Weekly tasks</h4>
                    <ul className="divide-y">
                      {tasks.map((row, i) => <li key={i} className="flex flex-wrap items-start justify-between gap-2 px-3 py-2">
                        <span className="wrap-anywhere min-w-0 flex-1 whitespace-pre-wrap">{row.task}</span>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={row.completed ? "success" : "outline"}>{row.completed ? "Completed" : "Open"}</Badge>
                          <span className="text-muted-foreground text-xs">{formatUpdate(row.updatedAt)}</span>
                        </div>
                      </li>)}
                    </ul>
                  </div>}
                </section>
              );
            })}
          </div>
        </details>
      ))}
    </div>
  );
}
