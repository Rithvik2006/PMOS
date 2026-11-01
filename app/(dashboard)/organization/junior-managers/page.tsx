import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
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
import { MoreDetailsDialog } from "@/components/shared/more-details-dialog";

type MemberRow = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  team: { department: { name: string } | null; team_leader: { full_name: string } | null } | null;
};

// Every active Junior Manager — with or without a TEA login. Details come
// from their own Profile page (once they have a login) or from the LC HR
// sheet import (Organization → Import from sheet).
export default async function JuniorManagerProfilesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "senior_manager") redirect("/dashboard");

  const supabase = await createClient();
  const orgManager = isOrgManager(user);

  const membersQuery = supabase
    .from("team_members")
    .select(
      "id, full_name, email, phone, team:teams!inner(department_id, department:departments!teams_department_id_fkey(name), team_leader:users!teams_team_leader_id_fkey(full_name))",
    )
    .eq("is_active", true)
    .order("full_name");
  const { data: membersRaw } =
    user.role === "vice_president" && user.departmentIds.length > 0 && !orgManager
      ? await membersQuery.in("team.department_id", user.departmentIds)
      : await membersQuery;
  const members = (membersRaw ?? []) as unknown as MemberRow[];

  const memberIds = members.map((m) => m.id);
  const { data: logins } =
    memberIds.length > 0
      ? await supabase.from("users").select("id, email, phone, avatar_url, team_member_id").in("team_member_id", memberIds)
      : { data: [] as { id: string; email: string; phone: string | null; avatar_url: string | null; team_member_id: string | null }[] };
  const loginByMember = new Map((logins ?? []).map((l) => [l.team_member_id!, l]));
  const userIds = (logins ?? []).map((l) => l.id);

  const ownerFilter = [
    ...(userIds.length > 0 ? [`user_id.in.(${userIds.join(",")})`] : []),
    ...(memberIds.length > 0 ? [`team_member_id.in.(${memberIds.join(",")})`] : []),
  ].join(",");
  const [{ data: details }, { data: extras }, { data: privates }] = await Promise.all([
    ownerFilter
      ? supabase.from("personal_details").select("*").or(ownerFilter)
      : Promise.resolve({ data: [] as Tables<"personal_details">[] }),
    // RLS: org managers only (the person sees theirs on their Profile page).
    orgManager && ownerFilter
      ? supabase.from("profile_extra_details").select("user_id, team_member_id, details").or(ownerFilter)
      : Promise.resolve({ data: [] as { user_id: string | null; team_member_id: string | null; details: unknown }[] }),
    orgManager && ownerFilter
      ? supabase.from("profile_sensitive_details").select("user_id, team_member_id, details").or(ownerFilter)
      : Promise.resolve({ data: [] as { user_id: string | null; team_member_id: string | null; details: unknown }[] }),
  ]);

  // A JM with a login keeps their own details under their user id; the
  // import uses the team-member id for those without one. Prefer the login's.
  const pick = <T extends { user_id: string | null; team_member_id: string | null }>(rows: T[] | null, memberId: string) => {
    const login = loginByMember.get(memberId);
    return (rows ?? []).find((r) => login && r.user_id === login.id) ?? (rows ?? []).find((r) => r.team_member_id === memberId);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Junior Manager Profiles</h1>
          <p className="text-muted-foreground">
            Every active Junior Manager — details they entered on their own Profile page, or imported from the LC HR sheet
          </p>
        </div>
        {orgManager && (
          <Button variant="outline" nativeButton={false} render={<Link href="/organization/profile-import" prefetch={false} />}>
            Import from sheet
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          {members.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No active Junior Managers found.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    {orgManager && <TableHead>Profile Picture</TableHead>}
                    {orgManager && <TableHead>More</TableHead>}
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
                  {members.map((m) => {
                    const login = loginByMember.get(m.id);
                    const d = pick(details, m.id);
                    const extra = pick(extras, m.id);
                    const priv = pick(privates, m.id);
                    return (
                      <TableRow key={m.id}>
                        <TableCell className="font-medium whitespace-nowrap">
                          {m.full_name}
                          {!login && <span className="text-muted-foreground block text-[10px] font-normal">no TEA login</span>}
                        </TableCell>
                        {orgManager && (
                          <TableCell>
                            <ProfilePictureCell fullName={m.full_name} avatarUrl={login?.avatar_url ?? null} />
                          </TableCell>
                        )}
                        {orgManager && (
                          <TableCell>
                            <MoreDetailsDialog
                              name={m.full_name}
                              extra={(extra?.details as Record<string, string>) ?? null}
                              sensitive={(priv?.details as Record<string, string>) ?? null}
                            />
                          </TableCell>
                        )}
                        <TableCell className="whitespace-nowrap">{d?.nickname ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{m.team?.team_leader?.full_name ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{m.team?.department?.name ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{login?.email ?? m.email ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{m.phone ?? login?.phone ?? "—"}</TableCell>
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
