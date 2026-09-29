import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { isOrgManager } from "@/lib/auth/guards";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getMembershipMovements, type DepartmentCount, type MembershipPerson } from "@/lib/dashboard-data";
import { formatPeriod } from "@/lib/period";
import { BackLink } from "@/components/shared/back-link";

function DepartmentBreakdown({ departments }: { departments: DepartmentCount[] }) {
  if (departments.length === 0) return null;
  return (
    <details className="rounded-md border">
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium">By department</summary>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Department</TableHead>
            <TableHead>At Start</TableHead>
            <TableHead>At End</TableHead>
            <TableHead>Change</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {departments.map((d) => {
            const delta = d.end - d.start;
            return (
              <TableRow key={d.name}>
                <TableCell className="font-medium">{d.name}</TableCell>
                <TableCell>{d.start}</TableCell>
                <TableCell>{d.end}</TableCell>
                <TableCell className={delta > 0 ? "text-emerald-600" : delta < 0 ? "text-red-600" : "text-muted-foreground"}>
                  {delta > 0 ? `+${delta}` : delta}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </details>
  );
}

function PersonList({ title, people, dateOf }: { title: string; people: MembershipPerson[]; dateOf: (p: MembershipPerson) => string | null }) {
  if (people.length === 0) return null;
  return (
    <details className="rounded-md border">
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
        {title} ({people.length})
      </summary>
      <ul className="divide-y border-t text-sm">
        {people.map((p, i) => (
          <li key={`${p.name}-${i}`} className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-1.5">
            <span>
              <span className="font-medium">{p.name}</span>
              <span className="text-muted-foreground"> — {p.label}{p.detail ? ` · ${p.detail}` : ""}</span>
            </span>
            <span className="text-muted-foreground text-xs">{dateOf(p)?.slice(0, 10)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export default async function MembershipGrowthPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isOrgManager(user)) redirect("/dashboard");

  const supabase = await createClient();
  const months = await getMembershipMovements(supabase);

  return (
    <div className="space-y-6">
      <div>
        <BackLink href="/dashboard" label="Back to Dashboard" />
        <h1 className="text-2xl font-semibold tracking-tight">Membership Growth</h1>
        <p className="text-muted-foreground">
          Every active person — Senior/Junior Managers, VPs, administrators, LCP and PM managers — month by month.
          People count from the month they were added until the date they resigned or were terminated. Junior Managers
          with a login are counted once.
        </p>
      </div>

      {months.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground p-6 text-sm">No members yet.</CardContent>
        </Card>
      ) : (
        months.map((m) => (
          <Card key={m.period}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                <span>{formatPeriod(m.period)}</span>
                <span className="text-sm font-normal">
                  {m.start} <span className="text-muted-foreground">at start</span>
                  {" + "}
                  <span className="text-emerald-600">{m.joined.length} joined</span>
                  {" − "}
                  <span className="text-red-600">{m.left.length} left</span>
                  {" = "}
                  <span className="font-semibold">{m.end}</span> <span className="text-muted-foreground">at end</span>
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <DepartmentBreakdown departments={m.byDepartment} />
              {m.joined.length === 0 && m.left.length === 0 ? (
                <p className="text-muted-foreground text-sm">No one joined or left this month.</p>
              ) : (
                <>
                  <PersonList title="Joined" people={m.joined} dateOf={(p) => p.joined} />
                  <PersonList title="Left (resigned or terminated)" people={m.left} dateOf={(p) => p.left} />
                </>
              )}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
