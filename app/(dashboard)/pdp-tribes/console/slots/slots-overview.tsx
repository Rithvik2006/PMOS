"use client";

import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SessionAttendance, sessionRoster, todayStr, type SessionRow } from "./session-attendance";

type Category = { id: string; title: string };
type Subcategory = { id: string; categoryId: string; title: string; slots: number; published: boolean };
type Enrollment = {
  subcategoryId: string;
  memberId: string;
  name: string;
  department: string;
  teamId: string;
  teamLeader: string;
  status: string;
  claimedAt: string;
  inactive: boolean;
};
type Member = { id: string; name: string; department: string; teamId: string; teamLeader: string };

export type SlotsData = {
  categories: Category[];
  subcategories: Subcategory[];
  enrollments: Enrollment[];
  members: Member[];
  sessions: SessionRow[];
};

const selectClass =
  "border-input bg-background h-8 rounded-lg border px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

function formatDay(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function SlotBar({ taken, slots }: { taken: number; slots: number }) {
  const pct = slots > 0 ? Math.min(100, Math.round((taken / slots) * 100)) : 0;
  return (
    <div className="bg-muted h-2 w-full overflow-hidden rounded-full">
      <div
        className={pct >= 100 ? "bg-destructive h-full rounded-full" : "bg-primary h-full rounded-full"}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <Card size="sm">
      <CardContent className="space-y-0.5">
        <p className="text-muted-foreground text-xs uppercase tracking-wide">{label}</p>
        <p className="text-2xl font-semibold tabular-nums">{value}</p>
        {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
      </CardContent>
    </Card>
  );
}

export function SlotsOverview({ data }: { data: SlotsData }) {
  const [department, setDepartment] = useState("all");
  const [teamLeader, setTeamLeader] = useState("all");
  const [query, setQuery] = useState("");

  const computed = useMemo(() => {
    const takenBySub = new Map<string, Enrollment[]>();
    for (const e of data.enrollments) takenBySub.set(e.subcategoryId, [...(takenBySub.get(e.subcategoryId) ?? []), e]);

    const pickedIds = new Set(data.enrollments.map((e) => e.memberId));
    const notPicked = data.members.filter((m) => !pickedIds.has(m.id));

    const departments = [...new Set([...data.members.map((m) => m.department), ...data.enrollments.map((e) => e.department)])].sort();

    const totalSlots = data.subcategories.reduce((n, s) => n + s.slots, 0);
    const totalTaken = data.subcategories.reduce((n, s) => n + (takenBySub.get(s.id)?.length ?? 0), 0);

    const leaders = [...new Set(data.members.map((m) => m.teamLeader))].sort();

    // One row per team (keyed by team id): its Team Leader, department, size,
    // and which subcategories its members picked.
    const subTitle = new Map(data.subcategories.map((s) => [s.id, s.title]));
    const teamMap = new Map<
      string,
      { teamId: string; teamLeader: string; department: string; members: number; picked: number; picks: Map<string, number> }
    >();
    for (const m of data.members) {
      const t = teamMap.get(m.teamId) ?? {
        teamId: m.teamId,
        teamLeader: m.teamLeader,
        department: m.department,
        members: 0,
        picked: 0,
        picks: new Map<string, number>(),
      };
      t.members += 1;
      if (pickedIds.has(m.id)) t.picked += 1;
      teamMap.set(m.teamId, t);
    }
    for (const e of data.enrollments) {
      const t = teamMap.get(e.teamId);
      if (!t) continue;
      const title = subTitle.get(e.subcategoryId) ?? "Unknown";
      t.picks.set(title, (t.picks.get(title) ?? 0) + 1);
    }
    const teams = [...teamMap.values()].sort(
      (a, b) => a.department.localeCompare(b.department) || a.teamLeader.localeCompare(b.teamLeader),
    );

    // Sessions held so far, and attendance across them (Present + Late out of
    // everyone marked, counting only people the session was for).
    const categoryOfSub = new Map(data.subcategories.map((s) => [s.id, s.categoryId]));
    const active = data.enrollments.filter((e) => !e.inactive);
    const today = todayStr();
    const held = data.sessions.filter((s) => s.date <= today);
    let attended = 0;
    let marked = 0;
    for (const s of held) {
      const ids = new Set(sessionRoster(s, active, categoryOfSub).map((r) => r.memberId));
      for (const m of s.marks) {
        if (!ids.has(m.memberId)) continue;
        marked += 1;
        if (m.status === "present" || m.status === "late") attended += 1;
      }
    }

    return {
      takenBySub,
      notPicked,
      departments,
      leaders,
      teams,
      totalSlots,
      totalTaken,
      categoryOfSub,
      active,
      sessionsHeld: held.length,
      attendancePct: marked > 0 ? Math.round((attended / marked) * 100) : null,
    };
  }, [data]);

  const {
    takenBySub,
    notPicked,
    departments,
    leaders,
    teams,
    totalSlots,
    totalTaken,
    categoryOfSub,
    active,
    sessionsHeld,
    attendancePct,
  } = computed;
  const q = query.trim().toLowerCase();
  const matches = (name: string, dept: string, tl: string) =>
    (department === "all" || dept === department) &&
    (teamLeader === "all" || tl === teamLeader) &&
    (q === "" || name.toLowerCase().includes(q) || tl.toLowerCase().includes(q));
  const filteredTeams = teams.filter(
    (t) => (department === "all" || t.department === department) && (teamLeader === "all" || t.teamLeader === teamLeader),
  );

  const fullCount = data.subcategories.filter((s) => (takenBySub.get(s.id)?.length ?? 0) >= s.slots).length;
  const filteredNotPicked = notPicked.filter((m) => matches(m.name, m.department, m.teamLeader));

  const notPickedByDept = new Map<string, number>();
  for (const m of notPicked) notPickedByDept.set(m.department, (notPickedByDept.get(m.department) ?? 0) + 1);
  const membersByDept = new Map<string, number>();
  for (const m of data.members) membersByDept.set(m.department, (membersByDept.get(m.department) ?? 0) + 1);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Stat label="Slots taken" value={`${totalTaken} / ${totalSlots}`} hint={`${totalSlots - totalTaken} left across ${data.subcategories.length} subcategories`} />
        <Stat label="Subcategories full" value={`${fullCount} / ${data.subcategories.length}`} />
        <Stat label="Junior Managers picked" value={`${data.members.length - notPicked.length} / ${data.members.length}`} />
        <Stat label="Yet to pick" value={notPicked.length} hint="Active Junior Managers with no subcategory" />
        <Stat
          label="Sessions held"
          value={sessionsHeld}
          hint={`${data.sessions.length - sessionsHeld} upcoming`}
        />
        <Stat
          label="Session attendance"
          value={attendancePct === null ? "—" : `${attendancePct}%`}
          hint="Present + Late, of everyone marked"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          className={selectClass}
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          aria-label="Filter people by department"
        >
          <option value="all">All departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select
          className={selectClass}
          value={teamLeader}
          onChange={(e) => setTeamLeader(e.target.value)}
          aria-label="Filter people by Team Leader"
        >
          <option value="all">All Team Leaders</option>
          {leaders.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
        <Input
          className="h-8 w-56"
          placeholder="Search by name or Team Leader"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search people by name or Team Leader"
        />
        <span className="text-muted-foreground text-xs">
          Filters the people lists and teams; slot counts always cover everyone.
        </span>
      </div>

      <Tabs defaultValue="subcategories">
        <TabsList>
          <TabsTrigger value="subcategories">By subcategory</TabsTrigger>
          <TabsTrigger value="teams">By team</TabsTrigger>
          <TabsTrigger value="departments">Department matrix</TabsTrigger>
          <TabsTrigger value="notpicked">Yet to pick ({notPicked.length})</TabsTrigger>
          <TabsTrigger value="sessions">Sessions &amp; attendance ({data.sessions.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="sessions">
          <SessionAttendance
            sessions={data.sessions}
            enrolled={active}
            categoryTitle={new Map(data.categories.map((c) => [c.id, c.title]))}
            subcategoryTitle={new Map(data.subcategories.map((s) => [s.id, s.title]))}
            categoryOfSub={categoryOfSub}
            matches={matches}
          />
        </TabsContent>

        <TabsContent value="subcategories" className="space-y-4">
          {data.categories.map((c) => {
            const subs = data.subcategories.filter((s) => s.categoryId === c.id);
            if (subs.length === 0) return null;
            const catSlots = subs.reduce((n, s) => n + s.slots, 0);
            const catTaken = subs.reduce((n, s) => n + (takenBySub.get(s.id)?.length ?? 0), 0);
            return (
              <Card key={c.id}>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle>{c.title}</CardTitle>
                  <span className="text-muted-foreground text-sm tabular-nums">
                    {catTaken} / {catSlots} taken · {catSlots - catTaken} left
                  </span>
                </CardHeader>
                <CardContent className="space-y-3">
                  {subs.map((s) => {
                    const people = takenBySub.get(s.id) ?? [];
                    const left = s.slots - people.length;
                    const byDept = new Map<string, number>();
                    for (const p of people) byDept.set(p.department, (byDept.get(p.department) ?? 0) + 1);
                    const visible = people.filter((p) => matches(p.name, p.department, p.teamLeader));
                    return (
                      <div key={s.id} className="space-y-2 rounded-lg border p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-medium">
                            {s.title}
                            {!s.published && (
                              <Badge variant="outline" className="ml-2">
                                Draft
                              </Badge>
                            )}
                          </p>
                          <div className="flex items-center gap-2 text-sm">
                            <span className="text-muted-foreground tabular-nums">
                              {people.length} / {s.slots}
                            </span>
                            <Badge variant={left <= 0 ? "destructive" : left <= 2 ? "warning" : "outline"}>
                              {left <= 0 ? "Full" : `${left} left`}
                            </Badge>
                          </div>
                        </div>
                        <SlotBar taken={people.length} slots={s.slots} />
                        {byDept.size > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {[...byDept.entries()]
                              .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
                              .map(([d, n]) => (
                                <Badge key={d} variant="secondary">
                                  {d} · {n}
                                </Badge>
                              ))}
                          </div>
                        )}
                        {people.length > 0 && (
                          <details className="text-sm">
                            <summary className="text-muted-foreground cursor-pointer select-none">
                              Who took it ({visible.length}
                              {visible.length !== people.length ? ` of ${people.length}` : ""})
                            </summary>
                            {visible.length === 0 ? (
                              <p className="text-muted-foreground py-2 text-xs">No one matches the current filter.</p>
                            ) : (
                              <ul className="divide-y pt-1">
                                {visible.map((p) => (
                                  <li key={p.memberId} className="flex items-center justify-between gap-2 py-1.5">
                                    <span>
                                      {p.name}
                                      {p.inactive && (
                                        <Badge variant="outline" className="ml-2">
                                          No longer active
                                        </Badge>
                                      )}
                                    </span>
                                    <span className="text-muted-foreground flex items-center gap-3 text-xs">
                                      <span>{p.department}</span>
                                      <span>TL: {p.teamLeader}</span>
                                      <span className="capitalize">{p.status.replace(/_/g, " ")}</span>
                                      <span className="tabular-nums">{formatDay(p.claimedAt)}</span>
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </details>
                        )}
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            );
          })}
        </TabsContent>

        <TabsContent value="teams">
          <Card>
            <CardContent className="p-0">
              {filteredTeams.length === 0 ? (
                <p className="text-muted-foreground p-6 text-sm">No teams match the current filter.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Team Leader</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead className="text-center">JMs</TableHead>
                      <TableHead className="text-center">Picked</TableHead>
                      <TableHead className="text-center">Yet to pick</TableHead>
                      <TableHead className="min-w-64">Subcategories picked</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredTeams.map((t) => {
                      const pending = t.members - t.picked;
                      return (
                        <TableRow key={t.teamId}>
                          <TableCell className="font-medium">{t.teamLeader}</TableCell>
                          <TableCell>{t.department}</TableCell>
                          <TableCell className="text-center tabular-nums">{t.members}</TableCell>
                          <TableCell className="text-center tabular-nums">
                            {t.picked}
                            <span className="text-muted-foreground text-xs">
                              {" "}
                              ({t.members > 0 ? Math.round((t.picked / t.members) * 100) : 0}%)
                            </span>
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge variant={pending === 0 ? "success" : "warning"}>{pending}</Badge>
                          </TableCell>
                          <TableCell className="whitespace-normal">
                            {t.picks.size === 0 ? (
                              <span className="text-muted-foreground text-xs">None yet</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {[...t.picks.entries()]
                                  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
                                  .map(([title, n]) => (
                                    <Badge key={title} variant="secondary">
                                      {title} · {n}
                                    </Badge>
                                  ))}
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="departments">
          <Card>
            <CardContent className="overflow-x-auto p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-56">Subcategory</TableHead>
                    {departments.map((d) => (
                      <TableHead key={d} className="text-center whitespace-normal">
                        {d}
                      </TableHead>
                    ))}
                    <TableHead className="text-center">Taken</TableHead>
                    <TableHead className="text-center">Left</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.categories.map((c) => {
                    const subs = data.subcategories.filter((s) => s.categoryId === c.id);
                    if (subs.length === 0) return null;
                    return [
                      <TableRow key={`h-${c.id}`} className="bg-muted/40">
                        <TableCell colSpan={departments.length + 3} className="text-xs font-semibold uppercase tracking-wide">
                          {c.title}
                        </TableCell>
                      </TableRow>,
                      ...subs.map((s) => {
                        const people = takenBySub.get(s.id) ?? [];
                        const left = s.slots - people.length;
                        return (
                          <TableRow key={s.id}>
                            <TableCell className="font-medium">{s.title}</TableCell>
                            {departments.map((d) => {
                              const n = people.filter((p) => p.department === d).length;
                              return (
                                <TableCell key={d} className="text-center tabular-nums">
                                  {n > 0 ? <span className="font-medium">{n}</span> : <span className="text-muted-foreground">·</span>}
                                </TableCell>
                              );
                            })}
                            <TableCell className="text-center tabular-nums">
                              {people.length} / {s.slots}
                            </TableCell>
                            <TableCell className="text-center">
                              <Badge variant={left <= 0 ? "destructive" : left <= 2 ? "warning" : "outline"}>
                                {left <= 0 ? "Full" : left}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        );
                      }),
                    ];
                  })}
                  <TableRow className="font-medium">
                    <TableCell>All subcategories</TableCell>
                    {departments.map((d) => (
                      <TableCell key={d} className="text-center tabular-nums">
                        {data.enrollments.filter((e) => e.department === d).length}
                      </TableCell>
                    ))}
                    <TableCell className="text-center tabular-nums">
                      {totalTaken} / {totalSlots}
                    </TableCell>
                    <TableCell className="text-center tabular-nums">{totalSlots - totalTaken}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notpicked" className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {departments
              .filter((d) => (notPickedByDept.get(d) ?? 0) > 0)
              .map((d) => (
                <button key={d} type="button" onClick={() => setDepartment(department === d ? "all" : d)}>
                  <Badge variant={department === d ? "default" : "secondary"}>
                    {d} · {notPickedByDept.get(d)} of {membersByDept.get(d) ?? 0}
                  </Badge>
                </button>
              ))}
          </div>
          <Card>
            <CardContent className="p-0">
              {filteredNotPicked.length === 0 ? (
                <p className="text-muted-foreground p-6 text-sm">
                  {notPicked.length === 0 ? "Everyone has picked a subcategory." : "No one matches the current filter."}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Junior Manager</TableHead>
                      <TableHead>Team Leader</TableHead>
                      <TableHead>Department</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {[...filteredNotPicked]
                      .sort(
                        (a, b) =>
                          a.department.localeCompare(b.department) ||
                          a.teamLeader.localeCompare(b.teamLeader) ||
                          a.name.localeCompare(b.name),
                      )
                      .map((m) => (
                        <TableRow key={m.id}>
                          <TableCell className="font-medium">{m.name}</TableCell>
                          <TableCell>{m.teamLeader}</TableCell>
                          <TableCell>{m.department}</TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
