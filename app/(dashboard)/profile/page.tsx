import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ProfileForm } from "./profile-form";
import { AvatarField } from "./avatar-field";
import { ROLE_LABEL } from "@/lib/nav-config";

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const [{ data: personalDetails }, { data: departments }] = await Promise.all([
    supabase.from("personal_details").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("departments").select("id, name").eq("is_active", true).order("name"),
  ]);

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
    </div>
  );
}
