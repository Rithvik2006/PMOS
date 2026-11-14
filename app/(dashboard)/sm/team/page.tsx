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
import {
  AddTeamMemberDialog,
  EditTeamMemberDialog,
  RemoveTeamMemberButton,
  CreateJmLoginDialog,
} from "./team-member-dialogs";
import { isSmTeamReportEnabled } from "@/lib/report-access";
import { TeamReportDownload } from "./team-report-download";

const STATUS_LABELS: Record<string, string> = {
  active: "Active",
  inactive: "Inactive",
  alumni: "Alumni",
  on_leave: "On Leave",
};

export default async function SmTeamPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "senior_manager") redirect("/dashboard");

  const supabase = await createClient();

  const { data: team } = await supabase
    .from("teams")
    .select("*")
    .eq("team_leader_id", user.id)
    .single();

  const { data: members } = team
    ? await supabase
        .from("team_members")
        .select("*")
        .eq("team_id", team.id)
        .order("is_active", { ascending: false })
        .order("full_name")
    : { data: [] };

  const activeCount = (members ?? []).filter((m) => m.is_active).length;
  // Offered only while an org manager has switched it on (Department Reports).
  const canDownloadReport = !!team && (await isSmTeamReportEnabled(supabase));

  const memberIds = (members ?? []).map((m) => m.id);
  const { data: logins } =
    memberIds.length > 0
      ? await supabase.from("users").select("id, team_member_id").in("team_member_id", memberIds)
      : { data: [] as { id: string; team_member_id: string | null }[] };
  const loginByMember = new Set((logins ?? []).map((u) => u.team_member_id));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My Team</h1>
          <p className="text-muted-foreground">
            {activeCount} active Junior Manager{activeCount === 1 ? "" : "s"}
          </p>
        </div>
        <AddTeamMemberDialog />
      </div>

      {team && canDownloadReport && <TeamReportDownload teamId={team.id} />}

      <Card>
        <CardContent className="p-0">
          {!members || members.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              No Junior Managers assigned yet. Add your first one above.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Login</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((m) => (
                  <TableRow key={m.id} className={!m.is_active ? "opacity-50" : undefined}>
                    <TableCell className="font-medium">{m.full_name}</TableCell>
                    <TableCell className="text-muted-foreground">{m.email ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{m.phone ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{STATUS_LABELS[m.membership_status]}</Badge>
                    </TableCell>
                    <TableCell>
                      {loginByMember.has(m.id) ? (
                        <Badge variant="success">Active</Badge>
                      ) : (
                        <CreateJmLoginDialog teamMemberId={m.id} fullName={m.full_name} />
                      )}
                    </TableCell>
                    <TableCell className="flex justify-end gap-1">
                      <EditTeamMemberDialog member={m} />
                      <RemoveTeamMemberButton member={m} />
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
