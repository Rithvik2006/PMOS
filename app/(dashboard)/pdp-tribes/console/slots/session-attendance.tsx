"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ATTENDANCE_STATUSES, ATTENDANCE_STATUS_BADGE_VARIANT, ATTENDANCE_STATUS_LABELS } from "@/lib/validation/attendance";

type Status = (typeof ATTENDANCE_STATUSES)[number];

export type SessionRow = {
  id: string;
  title: string;
  date: string;
  time: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
  rsvps: { memberId: string; attending: boolean }[];
  marks: { memberId: string; status: string }[];
};

type Enrolled = { subcategoryId: string; memberId: string; name: string; department: string; teamLeader: string };

const ATTENDED: string[] = ["present", "late"];

export const todayStr = () => new Date().toISOString().slice(0, 10);

// Who each session is for: a subcategory session → that subcategory's
// enrolled JMs; a whole-category session → everyone enrolled in any of its
// subcategories.
export function sessionRoster(s: SessionRow, enrolled: Enrolled[], categoryOfSub: Map<string, string>) {
  return enrolled.filter((e) =>
    s.subcategoryId ? e.subcategoryId === s.subcategoryId : categoryOfSub.get(e.subcategoryId) === s.categoryId,
  );
}

function pct(n: number, d: number) {
  return d > 0 ? Math.round((n / d) * 100) : null;
}

function PctBadge({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted-foreground text-xs">—</span>;
  return <Badge variant={value >= 80 ? "success" : value >= 60 ? "warning" : "destructive"}>{value}%</Badge>;
}

export function SessionAttendance({
  sessions,
  enrolled,
  categoryTitle,
  subcategoryTitle,
  categoryOfSub,
  matches,
}: {
  sessions: SessionRow[];
  enrolled: Enrolled[];
  categoryTitle: Map<string, string>;
  subcategoryTitle: Map<string, string>;
  categoryOfSub: Map<string, string>;
  matches: (name: string, department: string, teamLeader: string) => boolean;
}) {
  const today = todayStr();
  const held = sessions.filter((s) => s.date <= today);

  // Per person: sessions held for them, and how they were marked.
  const people = enrolled
    .filter((e) => matches(e.name, e.department, e.teamLeader))
    .map((e) => {
      const theirs = held.filter((s) => sessionRoster(s, [e], categoryOfSub).length > 0);
      const statuses = theirs.map((s) => s.marks.find((m) => m.memberId === e.memberId)?.status ?? null);
      const attended = statuses.filter((st) => st && ATTENDED.includes(st)).length;
      const marked = statuses.filter(Boolean).length;
      return {
        ...e,
        sessions: theirs.length,
        attended,
        missed: marked - attended,
        unmarked: theirs.length - marked,
        pct: pct(attended, marked),
      };
    })
    .sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101) || a.name.localeCompare(b.name));

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Sessions</CardTitle>
          <p className="text-muted-foreground text-sm">
            Every PDP session, whole-category or one subcategory. Attendance % counts Present and Late out of everyone
            marked.
          </p>
        </CardHeader>
        <CardContent className="p-0">
          {sessions.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No sessions scheduled yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Session</TableHead>
                  <TableHead>For</TableHead>
                  <TableHead className="text-center">Enrolled</TableHead>
                  <TableHead className="text-center">RSVP yes / no</TableHead>
                  <TableHead className="min-w-56">Attendance</TableHead>
                  <TableHead className="text-center">%</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.map((s) => {
                  const roster = sessionRoster(s, enrolled, categoryOfSub);
                  const rosterIds = new Set(roster.map((r) => r.memberId));
                  const marks = s.marks.filter((m) => rosterIds.has(m.memberId));
                  const rsvps = s.rsvps.filter((r) => rosterIds.has(r.memberId));
                  const counts = new Map<string, number>();
                  for (const m of marks) counts.set(m.status, (counts.get(m.status) ?? 0) + 1);
                  const attended = marks.filter((m) => ATTENDED.includes(m.status)).length;
                  const upcoming = s.date > today;
                  const forLabel = s.subcategoryId
                    ? (subcategoryTitle.get(s.subcategoryId) ?? "—")
                    : `${categoryTitle.get(s.categoryId ?? "") ?? "—"} (whole category)`;
                  return (
                    <TableRow key={s.id}>
                      <TableCell className="whitespace-normal">
                        <p className="font-medium">{s.title}</p>
                        <p className="text-muted-foreground text-xs">
                          {s.date}
                          {s.time ? ` at ${s.time.slice(0, 5)}` : ""}
                          {upcoming && " · upcoming"}
                        </p>
                      </TableCell>
                      <TableCell className="max-w-64 whitespace-normal text-sm">{forLabel}</TableCell>
                      <TableCell className="text-center tabular-nums">{roster.length}</TableCell>
                      <TableCell className="text-center tabular-nums">
                        {rsvps.filter((r) => r.attending).length} / {rsvps.filter((r) => !r.attending).length}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        {marks.length === 0 ? (
                          <span className="text-muted-foreground text-xs">{upcoming ? "Not held yet" : "Not marked"}</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {ATTENDANCE_STATUSES.filter((st) => counts.get(st)).map((st: Status) => (
                              <Badge key={st} variant={ATTENDANCE_STATUS_BADGE_VARIANT[st]}>
                                {counts.get(st)} {ATTENDANCE_STATUS_LABELS[st]}
                              </Badge>
                            ))}
                            {roster.length > marks.length && (
                              <Badge variant="outline">{roster.length - marks.length} not marked</Badge>
                            )}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-center">
                        <PctBadge value={pct(attended, marks.length)} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Attendance by Junior Manager</CardTitle>
          <p className="text-muted-foreground text-sm">
            Sessions held so far for each enrolled Junior Manager (their subcategory&apos;s and their whole category&apos;s),
            lowest attendance first. Follows the filters above.
          </p>
        </CardHeader>
        <CardContent className="p-0">
          {people.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No enrolled Junior Managers match the current filter.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Junior Manager</TableHead>
                  <TableHead>Subcategory</TableHead>
                  <TableHead>Team Leader</TableHead>
                  <TableHead className="text-center">Sessions</TableHead>
                  <TableHead className="text-center">Attended</TableHead>
                  <TableHead className="text-center">Missed</TableHead>
                  <TableHead className="text-center">Not marked</TableHead>
                  <TableHead className="text-center">%</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {people.map((p) => (
                  <TableRow key={p.memberId}>
                    <TableCell className="font-medium">
                      {p.name}
                      <p className="text-muted-foreground text-xs font-normal">{p.department}</p>
                    </TableCell>
                    <TableCell className="max-w-56 whitespace-normal text-sm">{subcategoryTitle.get(p.subcategoryId) ?? "—"}</TableCell>
                    <TableCell>{p.teamLeader}</TableCell>
                    <TableCell className="text-center tabular-nums">{p.sessions}</TableCell>
                    <TableCell className="text-center tabular-nums">{p.attended}</TableCell>
                    <TableCell className="text-center tabular-nums">{p.missed}</TableCell>
                    <TableCell className="text-center tabular-nums">{p.unmarked}</TableCell>
                    <TableCell className="text-center">
                      <PctBadge value={p.pct} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
