import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Tables } from "@/lib/types/database.types";
import { ProfilePictureCell } from "@/components/shared/profile-picture-cell";

// A Junior Manager only shows up here once their Senior Manager has given
// them a login (createJuniorManagerLogin) — only then do they have a
// `users` row (role "junior_manager") and can fill in their own Profile
// page, exactly like every other role. A team_members-only JM (no login
// yet) has nothing to show here.
export default async function JuniorManagerProfilesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "senior_manager") redirect("/dashboard");

  const supabase = await createClient();
  const canSeePfp = isOrgManager(user);

  const usersQuery = supabase
    .from("users")
    .select(
      "id, full_name, email, phone, avatar_url, team_member_id, department:departments!users_department_id_fkey(name)",
    )
    .eq("role", "junior_manager")
    .eq("is_active", true)
    .order("full_name");
  const { data: jms } =
    user.role === "vice_president" && user.departmentIds.length > 0 && !isOrgManager(user)
      ? await usersQuery.in("department_id", user.departmentIds)
      : await usersQuery;

  const jmIds = (jms ?? []).map((j) => j.id);
  const teamMemberIds = (jms ?? []).map((j) => j.team_member_id).filter((id): id is string => !!id);

  const [{ data: details }, { data: teamMembers }] = await Promise.all([
    jmIds.length > 0
      ? supabase.from("personal_details").select("*").in("user_id", jmIds)
      : Promise.resolve({ data: [] as Tables<"personal_details">[] }),
    teamMemberIds.length > 0
      ? supabase.from("team_members").select("id, team:teams(team_leader:users!teams_team_leader_id_fkey(full_name))").in("id", teamMemberIds)
      : Promise.resolve({ data: [] as { id: string; team: { team_leader: { full_name: string } | null } | null }[] }),
  ]);

  const detailsByUser = new Map((details ?? []).map((d) => [d.user_id, d]));
  const teamLeaderByTeamMember = new Map(
    (teamMembers ?? []).map((tm) => [tm.id, tm.team?.team_leader?.full_name ?? null]),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Junior Manager Profiles</h1>
        <p className="text-muted-foreground">Everything Junior Managers have entered on their own Profile page</p>
      </div>

      <Card>
        <CardContent className="p-0">
          {!jms || jms.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No Junior Manager logins found.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    {canSeePfp && <TableHead>Profile Picture</TableHead>}
                    <TableHead>Nickname</TableHead>
                    <TableHead>Team Leader</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Alternate Email</TableHead>
                    <TableHead>Birth Date</TableHead>
                    <TableHead>Recruitment Cycle</TableHead>
                    <TableHead>Previous Department</TableHead>
                    <TableHead>Previous Role</TableHead>
                    <TableHead>T-shirt Size</TableHead>
                    <TableHead>College</TableHead>
                    <TableHead>Year of Studies</TableHead>
                    <TableHead>Area of Study</TableHead>
                    <TableHead>Instagram</TableHead>
                    <TableHead>Exchange</TableHead>
                    <TableHead>Countries Visited</TableHead>
                    <TableHead>Conferences Attended</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {jms.map((jm) => {
                    const d = detailsByUser.get(jm.id);
                    return (
                      <TableRow key={jm.id}>
                        <TableCell className="font-medium whitespace-nowrap">{jm.full_name}</TableCell>
                        {canSeePfp && (
                          <TableCell>
                            <ProfilePictureCell fullName={jm.full_name} avatarUrl={jm.avatar_url} />
                          </TableCell>
                        )}
                        <TableCell className="whitespace-nowrap">{d?.nickname ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          {(jm.team_member_id && teamLeaderByTeamMember.get(jm.team_member_id)) ?? "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{jm.department?.name ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{jm.email}</TableCell>
                        <TableCell className="whitespace-nowrap">{jm.phone ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{d?.alternate_email ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{d?.birth_date ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{d?.recruitment_cycle ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{d?.previous_department ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{d?.previous_role ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{d?.tshirt_size ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{d?.college ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{d?.year_of_studies ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{d?.area_of_study ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{d?.instagram ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{d?.exchange ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{d?.countries_visited ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{d?.conferences_attended ?? "—"}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
