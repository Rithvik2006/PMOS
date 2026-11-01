import Link from "next/link";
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
import { MoreDetailsDialog } from "@/components/shared/more-details-dialog";
import { Button } from "@/components/ui/button";

const ROLE_NOTE: Record<string, string> = { pm_manager: "PM Manager", vice_president: "VP", lcp: "LCP" };

export default async function SeniorManagerProfilesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "senior_manager") redirect("/dashboard");

  const supabase = await createClient();
  const canSeePfp = isOrgManager(user);

  const usersQuery = supabase
    .from("users")
    .select("id, full_name, role, email, phone, avatar_url, department:departments!users_department_id_fkey(name)")
    // PM Managers are Senior-Manager-tier, so they're listed alongside SMs;
    // VPs and the LCP are here too (their details come from the same sheet).
    .in("role", ["senior_manager", "pm_manager", "vice_president", "lcp"])
    .eq("is_active", true)
    .order("full_name");
  const { data: sms } =
    user.role === "vice_president" && user.departmentIds.length > 0 && !isOrgManager(user)
      ? await usersQuery.in("department_id", user.departmentIds)
      : await usersQuery;

  const smIds = (sms ?? []).map((s) => s.id);
  const { data: details } =
    smIds.length > 0
      ? await supabase.from("personal_details").select("*").in("user_id", smIds)
      : { data: [] as Tables<"personal_details">[] };

  const detailsByUser = new Map((details ?? []).map((d) => [d.user_id, d]));

  // Imported "More details" / private details — RLS: org managers only.
  const [{ data: extras }, { data: privates }] =
    canSeePfp && smIds.length > 0
      ? await Promise.all([
          supabase.from("profile_extra_details").select("user_id, details").in("user_id", smIds),
          supabase.from("profile_sensitive_details").select("user_id, details").in("user_id", smIds),
        ])
      : [{ data: [] as { user_id: string | null; details: unknown }[] }, { data: [] as { user_id: string | null; details: unknown }[] }];
  const extraByUser = new Map((extras ?? []).map((e) => [e.user_id, e.details as Record<string, string>]));
  const privateByUser = new Map((privates ?? []).map((e) => [e.user_id, e.details as Record<string, string>]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Senior Manager Profiles</h1>
          <p className="text-muted-foreground">
            Senior Managers, PM Managers, VPs and the LCP — details from their own Profile page or the LC HR sheet
          </p>
        </div>
        {canSeePfp && (
          <Button variant="outline" nativeButton={false} render={<Link href="/organization/profile-import" prefetch={false} />}>
            Import from sheet
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          {!sms || sms.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No Senior Managers, PM Managers or VPs found.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    {canSeePfp && <TableHead>Profile Picture</TableHead>}
                    {canSeePfp && <TableHead>More</TableHead>}
                    <TableHead>Nickname</TableHead>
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
                  {sms.map((sm) => {
                    const d = detailsByUser.get(sm.id);
                    return (
                      <TableRow key={sm.id}>
                        <TableCell className="font-medium whitespace-nowrap">
                          {sm.full_name}
                          {ROLE_NOTE[sm.role] && <span className="text-muted-foreground"> ({ROLE_NOTE[sm.role]})</span>}
                        </TableCell>
                        {canSeePfp && (
                          <TableCell>
                            <ProfilePictureCell fullName={sm.full_name} avatarUrl={sm.avatar_url} />
                          </TableCell>
                        )}
                        {canSeePfp && (
                          <TableCell>
                            <MoreDetailsDialog
                              name={sm.full_name}
                              extra={extraByUser.get(sm.id) ?? null}
                              sensitive={privateByUser.get(sm.id) ?? null}
                            />
                          </TableCell>
                        )}
                        <TableCell className="whitespace-nowrap">{d?.nickname ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{sm.department?.name ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{sm.email}</TableCell>
                        <TableCell className="whitespace-nowrap">{sm.phone ?? "—"}</TableCell>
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
