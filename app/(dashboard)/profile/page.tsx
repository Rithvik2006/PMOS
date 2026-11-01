import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ProfileForm } from "./profile-form";
import { AvatarField } from "./avatar-field";
import { ROLE_LABEL } from "@/lib/nav-config";
import { DetailList } from "@/components/shared/more-details-dialog";

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const [{ data: personalDetails }, { data: departments }, { data: imported }] = await Promise.all([
    supabase.from("personal_details").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("departments").select("id, name").eq("is_active", true).order("name"),
    // Answers imported from the LC HR sheet that have no field below (RLS:
    // only org managers and you can see these).
    supabase
      .from("profile_extra_details")
      .select("details, imported_at")
      .or(user.team_member_id ? `user_id.eq.${user.id},team_member_id.eq.${user.team_member_id}` : `user_id.eq.${user.id}`)
      .order("imported_at", { ascending: false })
      .limit(1),
  ]);
  const moreDetails = Object.entries((imported?.[0]?.details as Record<string, string> | undefined) ?? {});

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Profile</h1>
        <p className="text-muted-foreground">
          {user.full_name} · {ROLE_LABEL[user.role]}
          {user.department ? ` · ${user.department.name}` : ""}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>Managed by your LCP, VPPM, or PM Managers.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <div className="text-muted-foreground">Email</div>
            <div>{user.email}</div>
          </div>
          <div>
            <div className="text-muted-foreground">Phone</div>
            <div>{user.phone ?? "—"}</div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Profile Picture</CardTitle>
        </CardHeader>
        <CardContent>
          <AvatarField userId={user.id} fullName={user.full_name} avatarUrl={user.avatar_url} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Personal Details</CardTitle>
          <CardDescription>You can edit these yourself.</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm existing={personalDetails ?? null} departments={departments ?? []} />
        </CardContent>
      </Card>

      {moreDetails.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>More details</CardTitle>
            <CardDescription>
              From the LC HR sheet. Only you and the org team (LCP, VPPM, PM Managers) can see these — ask them if
              something needs changing.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DetailList entries={moreDetails} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
