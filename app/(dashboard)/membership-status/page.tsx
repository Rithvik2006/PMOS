import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MembershipStatusDialog } from "./membership-status-dialog";
import { parsePeriod, formatPeriod } from "@/lib/period";
import { PeriodNav } from "@/components/shared/period-nav";
import { MEMBERSHIP_STATUS_LABELS } from "@/lib/validation/membership-status";
import { isOrgManager } from "@/lib/auth/guards";
import type { Tables } from "@/lib/types/database.types";

export default async function MembershipStatusPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const period = parsePeriod((await searchParams).period);
  const supabase = await createClient();

  if (user.role === "senior_manager") {
    const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", user.id).single();

    const { data: members } = team
      ? await supabase
          .from("team_members")
          .select("*")
          .eq("team_id", team.id)
          .eq("is_active", true)
          .order("full_name")
      : { data: [] as Tables<"team_members">[] };

    const memberIds = (members ?? []).map((m) => m.id);
    const { data: statuses } =
      memberIds.length > 0
        ? await supabase
            .from("membership_status")
            .select("*")
            .in("team_member_id", memberIds)
            .eq("period", period)
        : { data: [] as Tables<"membership_status">[] };

    const statusByMember = new Map((statuses ?? []).map((s) => [s.team_member_id, s]));

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Membership Status</h1>
            <p className="text-muted-foreground">{formatPeriod(period)}</p>
          </div>
          <PeriodNav basePath="/membership-status" period={period} />
        </div>
        <Card>
          <CardContent className="p-0">
            {!members || members.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">
                No Junior Managers on your team yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Junior Manager</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Remarks</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.map((m) => {
                    const current = statusByMember.get(m.id);
                    return (
                      <TableRow key={m.id}>
                        <TableCell className="font-medium">{m.full_name}</TableCell>
                        <TableCell>
                          {current ? (
                            <Badge variant="secondary">
                              {MEMBERSHIP_STATUS_LABELS[current.status]}
                            </Badge>
                          ) : (
                            <Badge variant="outline">Not set</Badge>
                          )}
                        </TableCell>
                        <TableCell className="max-w-xs truncate text-muted-foreground">
                          {current?.remarks ?? "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          <MembershipStatusDialog
 key={period}
                            teamMemberId={m.id}
                            teamMemberName={m.full_name}
                            period={period}
                            current={current ? { status: current.status, remarks: current.remarks } : null}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // vice_president / pm_manager / lcp / administrator — org-wide/dept read view
  const teamsQuery = supabase.from("teams").select("*, team_leader:users!teams_team_leader_id_fkey(full_name)");
  const { data: teams } =
    user.role === "vice_president" && user.departmentIds.length > 0 && !isOrgManager(user)
      ? await teamsQuery.in("department_id", user.departmentIds)
      : await teamsQuery;

  const teamIds = (teams ?? []).map((t) => t.id);
  const { data: members } =
    teamIds.length > 0
      ? await supabase
          .from("team_members")
          .select("*")
          .in("team_id", teamIds)
          .eq("is_active", true)
          .order("full_name")
      : { data: [] as Tables<"team_members">[] };

  const memberIds = (members ?? []).map((m) => m.id);
  const { data: statuses } =
    memberIds.length > 0
      ? await supabase.from("membership_status").select("*").in("team_member_id", memberIds).eq("period", period)
      : { data: [] as Tables<"membership_status">[] };

  const statusByMember = new Map((statuses ?? []).map((s) => [s.team_member_id, s]));
  const teamById = new Map((teams ?? []).map((t) => [t.id, t]));
  const membersByTeam = new Map<string, Tables<"team_members">[]>();
  for (const m of members ?? []) {
    const list = membersByTeam.get(m.team_id) ?? [];
    list.push(m);
    membersByTeam.set(m.team_id, list);
  }

  const canOverride = isOrgManager(user);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Membership Status</h1>
          <p className="text-muted-foreground">
            {formatPeriod(period)}
            {canOverride && " · you can overwrite a Team Leader's entry with a reason"}
          </p>
        </div>
        <PeriodNav basePath="/membership-status" period={period} />
      </div>

      {!teams || teams.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">No teams found.</CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {[...teamById.entries()].map(([teamId, team]) => {
            const teamMembers = membersByTeam.get(teamId) ?? [];
            if (teamMembers.length === 0) return null;
            return (
              <div key={teamId} className="space-y-2">
                <h2 className="text-lg font-medium">{team.team_leader?.full_name}</h2>
                <Card>
                  <CardContent className="p-0">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Junior Manager</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Remarks</TableHead>
                          {canOverride && <TableHead className="text-right">Actions</TableHead>}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {teamMembers.map((m) => {
                          const current = statusByMember.get(m.id);
                          return (
                            <TableRow key={m.id}>
                              <TableCell className="font-medium">{m.full_name}</TableCell>
                              <TableCell>
                                {current ? (
                                  <Badge variant="secondary">
                                    {MEMBERSHIP_STATUS_LABELS[current.status]}
                                  </Badge>
                                ) : (
                                  <Badge variant="outline">Not set</Badge>
                                )}
                              </TableCell>
                              <TableCell className="max-w-xs truncate text-muted-foreground">
                                {current?.remarks ?? "—"}
                              </TableCell>
                              {canOverride && (
                                <TableCell className="flex justify-end gap-1 text-right">
                                  {current && (
                                    <Link
                                      href={`/activity-log?record=${current.id}`}
                                      className="text-primary self-center text-sm hover:underline"
                                    >
                                      History
                                    </Link>
                                  )}
                                  <MembershipStatusDialog
 key={period}
                                    teamMemberId={m.id}
                                    teamMemberName={m.full_name}
                                    period={period}
                                    current={
                                      current ? { status: current.status, remarks: current.remarks } : null
                                    }
                                    isOverride
                                  />
                                </TableCell>
                              )}
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
