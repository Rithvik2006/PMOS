"use client";

import { Fragment, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatWeekLabel } from "@/lib/week";

// Plain-data mirror of lib/weekly-report.ts (kept local: that module is
// server-only and can't be imported into a client component).
type Counts = {
  assigned: number;
  done: number;
  target: number;
  achieved: number;
  meetings: number;
  present: number;
  attendanceTotal: number;
};
type Member = {
  id: string;
  name: string;
  tasks: { text: string; done: boolean }[];
  records: { parameter: string; target: number | null; achieved: number | null }[];
  comment: string | null;
};
type Team = {
  teamId: string;
  teamLeader: string;
  teamName: string | null;
  departmentId: string;
  department: string;
  memberCount: number;
  weekly: Record<string, Counts>;
  rewardPoints: number;
  meetingTypes: string[];
  members: Member[];
};
export type WeeklyReportData = { weeks: string[]; selected: string; teams: Team[] };

// Series colours follow the measure, never the rank: completion is always
// series 1, target achieved always series 2.
const COMPLETION_COLOR = "var(--chart-1)";
const ACHIEVED_COLOR = "var(--chart-2)";

const selectClass =
  "border-input bg-background h-8 rounded-lg border px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

const tooltipStyle = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: "var(--radius-md)",
  color: "var(--popover-foreground)",
  fontSize: 12,
};

const tick = { fill: "var(--muted-foreground)", fontSize: 11 };

const pct = (num: number, den: number): number | null => (den > 0 ? Math.round((num / den) * 100) : null);
const show = (v: number | null) => (v === null ? "—" : `${v}%`);

function sum(teams: Team[], week: string): Counts {
  const total: Counts = { assigned: 0, done: 0, target: 0, achieved: 0, meetings: 0, present: 0, attendanceTotal: 0 };
  for (const t of teams) {
    const c = t.weekly[week];
    if (!c) continue;
    for (const k of Object.keys(total) as (keyof Counts)[]) total[k] += c[k];
  }
  return total;
}

function Delta({ now, before, unit = "" }: { now: number | null; before: number | null; unit?: string }) {
  if (now === null || before === null) return <span className="text-muted-foreground text-xs">no prior week</span>;
  const diff = now - before;
  if (diff === 0) return <span className="text-muted-foreground text-xs">— same as last week</span>;
  return (
    <span className="text-muted-foreground text-xs">
      {diff > 0 ? "▲" : "▼"} {Math.abs(diff)}
      {unit} vs last week
    </span>
  );
}

function Kpi({
  label,
  value,
  detail,
  children,
}: {
  label: string;
  value: string | number;
  detail?: string;
  children?: React.ReactNode;
}) {
  return (
    <Card size="sm">
      <CardContent className="space-y-0.5">
        <p className="text-muted-foreground text-xs uppercase tracking-wide">{label}</p>
        <p className="text-2xl font-semibold tabular-nums">{value}</p>
        {detail && <p className="text-muted-foreground text-xs">{detail}</p>}
        {children}
      </CardContent>
    </Card>
  );
}

function MiniBar({ value, color = COMPLETION_COLOR }: { value: number | null; color?: string }) {
  return (
    <div className="bg-muted h-1.5 w-20 overflow-hidden rounded-full">
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, value ?? 0)}%`, background: color }} />
    </div>
  );
}

type SortKey = "team" | "members" | "completion" | "achieved" | "meetings" | "attendance" | "points" | "flags";

function SortHeader({
  k,
  sortKey,
  sortDesc,
  onSort,
  children,
  className,
}: {
  k: SortKey;
  sortKey: SortKey;
  sortDesc: boolean;
  onSort: (k: SortKey) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <TableHead className={className}>
      <button type="button" onClick={() => onSort(k)} className="hover:text-foreground inline-flex items-center gap-1">
        {children}
        {sortKey === k && <span aria-hidden>{sortDesc ? "▼" : "▲"}</span>}
      </button>
    </TableHead>
  );
}

export function WeeklyReportView({ data }: { data: WeeklyReportData }) {
  const [department, setDepartment] = useState("all");
  const [leader, setLeader] = useState("all");
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("team");
  const [sortDesc, setSortDesc] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const selected = data.selected;
  const previous = data.weeks[data.weeks.length - 2];

  const departments = useMemo(
    () => [...new Map(data.teams.map((t) => [t.departmentId, t.department])).entries()].sort((a, b) => a[1].localeCompare(b[1])),
    [data.teams],
  );
  const leaders = useMemo(() => [...new Set(data.teams.map((t) => t.teamLeader))].sort(), [data.teams]);

  const q = query.trim().toLowerCase();
  const teams = data.teams.filter(
    (t) =>
      (department === "all" || t.departmentId === department) &&
      (leader === "all" || t.teamLeader === leader) &&
      (q === "" || t.teamLeader.toLowerCase().includes(q) || (t.teamName ?? "").toLowerCase().includes(q)),
  );

  const now = sum(teams, selected);
  const before = previous ? sum(teams, previous) : null;
  const completion = pct(now.done, now.assigned);
  const achieved = pct(now.achieved, now.target);
  const attendance = pct(now.present, now.attendanceTotal);
  const members = teams.reduce((n, t) => n + t.memberCount, 0);
  const teamsWithoutTasks = teams.filter((t) => t.memberCount > 0 && t.weekly[selected].assigned === 0);
  const jmsWithoutTasks = teams.reduce((n, t) => n + t.members.filter((m) => m.tasks.length === 0).length, 0);
  const rewardPoints = teams.reduce((n, t) => n + t.rewardPoints, 0);

  const trend = data.weeks.map((w) => {
    const s = sum(teams, w);
    return {
      week: formatWeekLabel(w).split(" – ")[0],
      "Task completion": pct(s.done, s.assigned),
      "Target achieved": pct(s.achieved, s.target),
    };
  });

  const byDepartment = departments
    .map(([id, name]) => {
      const s = sum(
        teams.filter((t) => t.departmentId === id),
        selected,
      );
      return {
        name,
        "Task completion": pct(s.done, s.assigned),
        "Target achieved": pct(s.achieved, s.target),
        teams: teams.filter((t) => t.departmentId === id).length,
      };
    })
    .filter((d) => d.teams > 0);

  const rows = teams.map((t) => {
    const c = t.weekly[selected];
    const flags: string[] = [];
    if (t.memberCount > 0 && c.assigned === 0) flags.push("No tasks assigned");
    else {
      const comp = pct(c.done, c.assigned);
      if (comp !== null && comp < 50) flags.push(`Task completion ${comp}%`);
      const without = t.members.filter((m) => m.tasks.length === 0).length;
      if (without > 0) flags.push(`${without} JM${without === 1 ? "" : "s"} without tasks`);
    }
    if (c.target === 0 && t.memberCount > 0) flags.push("No targets set");
    if (c.meetings === 0 && t.memberCount > 0) flags.push("No engagement held");
    return {
      team: t,
      c,
      completion: pct(c.done, c.assigned),
      achieved: pct(c.achieved, c.target),
      attendance: pct(c.present, c.attendanceTotal),
      flags,
    };
  });

  const sorted = [...rows].sort((a, b) => {
    const val = (r: (typeof rows)[number]): number | string => {
      switch (sortKey) {
        case "team":
          return `${r.team.department}|${r.team.teamLeader}`;
        case "members":
          return r.team.memberCount;
        case "completion":
          return r.completion ?? -1;
        case "achieved":
          return r.achieved ?? -1;
        case "meetings":
          return r.c.meetings;
        case "attendance":
          return r.attendance ?? -1;
        case "points":
          return r.team.rewardPoints;
        case "flags":
          return r.flags.length;
      }
    };
    const av = val(a);
    const bv = val(b);
    const cmp = typeof av === "string" ? av.localeCompare(bv as string) : (av as number) - (bv as number);
    return sortDesc ? -cmp : cmp;
  });

  const ranking = rows
    .map((r) => ({ label: r.team.teamLeader, "Task completion": r.completion ?? 0, assigned: r.c.assigned, noTasks: r.c.assigned === 0 }))
    .sort((a, b) => b["Task completion"] - a["Task completion"]);

  const attention = rows.filter((r) => r.flags.length > 0).sort((a, b) => b.flags.length - a.flags.length);

  function sortBy(key: SortKey) {
    if (key === sortKey) setSortDesc((d) => !d);
    else {
      setSortKey(key);
      setSortDesc(key !== "team");
    }
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select className={selectClass} value={department} onChange={(e) => setDepartment(e.target.value)} aria-label="Filter by department">
          <option value="all">All departments</option>
          {departments.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select className={selectClass} value={leader} onChange={(e) => setLeader(e.target.value)} aria-label="Filter by Team Leader">
          <option value="all">All Team Leaders</option>
          {leaders.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
        <Input
          className="h-8 w-56"
          placeholder="Search Team Leader or team"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search teams"
        />
        <span className="text-muted-foreground text-xs">
          {teams.length} of {data.teams.length} teams · {members} Junior Managers · filters apply to every number and chart below
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Tasks assigned" value={now.assigned} detail={`${now.done} completed`}>
          <Delta now={now.assigned} before={before?.assigned ?? null} />
        </Kpi>
        <Kpi label="Task completion" value={show(completion)} detail={`${now.done} of ${now.assigned} tasks`}>
          <Delta now={completion} before={before ? pct(before.done, before.assigned) : null} unit=" pts" />
        </Kpi>
        <Kpi label="Target achieved" value={show(achieved)} detail={`${now.achieved} of ${now.target}`}>
          <Delta now={achieved} before={before ? pct(before.achieved, before.target) : null} unit=" pts" />
        </Kpi>
        <Kpi label="Engagements held" value={now.meetings} detail={`${show(attendance)} attendance`}>
          <Delta now={now.meetings} before={before?.meetings ?? null} />
        </Kpi>
        <Kpi label="Teams with no tasks" value={teamsWithoutTasks.length} detail={`of ${teams.length} teams`} />
        <Kpi label="JMs with no tasks" value={jmsWithoutTasks} detail={`of ${members} Junior Managers`} />
        <Kpi label="Teams needing attention" value={attention.length} detail="see the list below" />
        <Kpi label="Reward points awarded" value={rewardPoints} detail="pending + approved this week" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Six-week trend</CardTitle>
            <p className="text-muted-foreground text-xs">Task completion and target achieved, % — the selected week is the last point</p>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={trend} margin={{ left: -16, right: 8, top: 8 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="week" tick={tick} tickLine={false} axisLine={{ stroke: "var(--border)" }} />
                <YAxis tick={tick} tickLine={false} axisLine={false} domain={[0, (max: number) => Math.max(100, max)]} unit="%" />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => (v === null || v === undefined ? "—" : `${v}%`)} />
                <Legend formatter={(v) => <span className="text-muted-foreground font-mono text-[11px]">{v}</span>} />
                <Line type="monotone" dataKey="Task completion" stroke={COMPLETION_COLOR} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }} connectNulls />
                <Line type="monotone" dataKey="Target achieved" stroke={ACHIEVED_COLOR} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>By department — {formatWeekLabel(selected)}</CardTitle>
            <p className="text-muted-foreground text-xs">Task completion and target achieved, %</p>
          </CardHeader>
          <CardContent>
            {byDepartment.length === 0 ? (
              <p className="text-muted-foreground py-10 text-center text-sm">No teams match the filters.</p>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={byDepartment} margin={{ left: -16, right: 8, top: 8 }} barGap={2}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={tick} tickLine={false} axisLine={{ stroke: "var(--border)" }} interval={0} tickFormatter={(v: string) => v.replace(/\s*\(.*\)/, "").slice(0, 12)} />
                  <YAxis tick={tick} tickLine={false} axisLine={false} domain={[0, (max: number) => Math.max(100, max)]} unit="%" />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--muted)", opacity: 0.4 }} formatter={(v) => (v === null || v === undefined ? "—" : `${v}%`)} />
                  <Legend formatter={(v) => <span className="text-muted-foreground font-mono text-[11px]">{v}</span>} />
                  <Bar dataKey="Task completion" fill={COMPLETION_COLOR} radius={[4, 4, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="Target achieved" fill={ACHIEVED_COLOR} radius={[4, 4, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Task completion by team</CardTitle>
          <p className="text-muted-foreground text-xs">
            Share of assigned weekly tasks completed this week. Teams with no tasks assigned show as 0% and are marked.
          </p>
        </CardHeader>
        <CardContent>
          {ranking.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">No teams match the filters.</p>
          ) : (
            <ResponsiveContainer width="100%" height={Math.max(160, ranking.length * 26 + 20)}>
              <BarChart data={ranking} layout="vertical" margin={{ left: 8, right: 24, top: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tick={tick} tickLine={false} axisLine={false} unit="%" />
                <YAxis type="category" dataKey="label" width={150} tick={tick} tickLine={false} axisLine={false} interval={0} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                  formatter={(v, _n, item) => [
                    item.payload.noTasks ? "No tasks assigned" : `${v}% of ${item.payload.assigned} tasks`,
                    "Completion",
                  ]}
                />
                <Bar dataKey="Task completion" fill={COMPLETION_COLOR} radius={[0, 4, 4, 0]} maxBarSize={14} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Needs attention</CardTitle>
        </CardHeader>
        <CardContent>
          {attention.length === 0 ? (
            <p className="text-muted-foreground text-sm">Nothing flagged for the selected teams this week.</p>
          ) : (
            <ul className="divide-y">
              {attention.map((r) => (
                <li key={r.team.teamId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span>
                    <span className="font-medium">{r.team.teamLeader}</span>
                    <span className="text-muted-foreground"> · {r.team.department}</span>
                  </span>
                  <span className="flex flex-wrap gap-1.5">
                    {r.flags.map((f) => (
                      <Badge key={f} variant="warning">
                        {f}
                      </Badge>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Teams — {formatWeekLabel(selected)}</CardTitle>
          <p className="text-muted-foreground text-xs">Click a column to sort, a team to see each Junior Manager&apos;s tasks and targets.</p>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <SortHeader k="team" sortKey={sortKey} sortDesc={sortDesc} onSort={sortBy}>Team Leader</SortHeader>
                <SortHeader k="members" sortKey={sortKey} sortDesc={sortDesc} onSort={sortBy} className="text-center">
                  JMs
                </SortHeader>
                <SortHeader k="completion" sortKey={sortKey} sortDesc={sortDesc} onSort={sortBy}>Tasks</SortHeader>
                <SortHeader k="achieved" sortKey={sortKey} sortDesc={sortDesc} onSort={sortBy}>Target achieved</SortHeader>
                <SortHeader k="meetings" sortKey={sortKey} sortDesc={sortDesc} onSort={sortBy} className="text-center">
                  Engagements
                </SortHeader>
                <SortHeader k="attendance" sortKey={sortKey} sortDesc={sortDesc} onSort={sortBy} className="text-center">
                  Attendance
                </SortHeader>
                <SortHeader k="points" sortKey={sortKey} sortDesc={sortDesc} onSort={sortBy} className="text-center">
                  Reward pts
                </SortHeader>
                <SortHeader k="flags" sortKey={sortKey} sortDesc={sortDesc} onSort={sortBy} className="text-center">
                  Flags
                </SortHeader>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((r) => {
                const open = expanded === r.team.teamId;
                return (
                  <Fragment key={r.team.teamId}>
                    <TableRow className="cursor-pointer" onClick={() => setExpanded(open ? null : r.team.teamId)}>
                      <TableCell>
                        <p className="font-medium">
                          <span aria-hidden className="text-muted-foreground mr-1.5 text-xs">
                            {open ? "▼" : "▶"}
                          </span>
                          {r.team.teamLeader}
                        </p>
                        <p className="text-muted-foreground pl-5 text-xs">
                          {[r.team.teamName, r.team.department].filter(Boolean).join(" · ")}
                        </p>
                      </TableCell>
                      <TableCell className="text-center tabular-nums">{r.team.memberCount}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <MiniBar value={r.completion} />
                          <span className="text-xs tabular-nums">
                            {r.c.assigned === 0 ? "none assigned" : `${r.c.done}/${r.c.assigned} · ${show(r.completion)}`}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <MiniBar value={r.achieved} color={ACHIEVED_COLOR} />
                          <span className="text-xs tabular-nums">
                            {r.c.target === 0 ? "no targets" : `${r.c.achieved}/${r.c.target} · ${show(r.achieved)}`}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-center tabular-nums">{r.c.meetings}</TableCell>
                      <TableCell className="text-center tabular-nums">{show(r.attendance)}</TableCell>
                      <TableCell className="text-center tabular-nums">{r.team.rewardPoints}</TableCell>
                      <TableCell className="text-center">
                        {r.flags.length === 0 ? (
                          <span className="text-muted-foreground text-xs">—</span>
                        ) : (
                          <Badge variant="warning">{r.flags.length}</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                    {open && (
                      <TableRow>
                        <TableCell colSpan={8} className="bg-muted/30 whitespace-normal">
                          <div className="space-y-3 py-1">
                            {r.team.meetingTypes.length > 0 && (
                              <p className="text-xs">
                                <span className="font-medium">Engagements this week: </span>
                                {r.team.meetingTypes.join(", ")}
                              </p>
                            )}
                            {r.flags.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {r.flags.map((f) => (
                                  <Badge key={f} variant="warning">
                                    {f}
                                  </Badge>
                                ))}
                              </div>
                            )}
                            <div className="grid gap-3 md:grid-cols-2">
                              {r.team.members.map((m) => {
                                const done = m.tasks.filter((t) => t.done).length;
                                return (
                                  <div key={m.id} className="bg-card space-y-1.5 rounded-lg border p-3 text-sm">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-medium">{m.name}</span>
                                      <span className="text-muted-foreground text-xs tabular-nums">
                                        {m.tasks.length === 0 ? "no tasks" : `${done}/${m.tasks.length} tasks done`}
                                      </span>
                                    </div>
                                    {m.tasks.length > 0 && (
                                      <ul className="space-y-0.5 text-xs">
                                        {m.tasks.map((t, i) => (
                                          <li key={i} className={t.done ? "text-muted-foreground" : undefined}>
                                            <span aria-hidden>{t.done ? "✓" : "○"}</span> {t.text}
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                    {m.records.length > 0 && (
                                      <div className="flex flex-wrap gap-1">
                                        {m.records.map((rec, i) => (
                                          <Badge key={i} variant="secondary">
                                            {rec.parameter}: {rec.achieved ?? "—"}/{rec.target ?? "—"}
                                          </Badge>
                                        ))}
                                      </div>
                                    )}
                                    {m.comment && <p className="text-muted-foreground text-xs italic">“{m.comment}”</p>}
                                  </div>
                                );
                              })}
                              {r.team.members.length === 0 && (
                                <p className="text-muted-foreground text-xs">No active Junior Managers on this team.</p>
                              )}
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
              {sorted.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-muted-foreground py-6 text-center text-sm">
                    No teams match the filters.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <p className="text-muted-foreground text-xs">
        Task completion = completed ÷ assigned weekly tasks. Target achieved = sum of achieved ÷ sum of targets on the Performance page.
        Attendance counts present and late. Reward points are pending and approved awards created that week. Weeks run Monday to Sunday.
      </p>
    </div>
  );
}
