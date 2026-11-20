import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { isOrgManager } from "@/lib/auth/guards";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApplicationSettingsForm } from "./settings-form";
import { AudienceForm } from "./audience-form";
import { HeaderImageForm } from "./header-image-form";
import { ResponseViewersForm } from "./response-viewers-form";
import { PublicLinkForm } from "./public-link-form";

export default async function ApplicationSettingsPage({
  params,
}: {
  params: Promise<{ applicationId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isOrgManager(user)) redirect("/applications");

  const { applicationId } = await params;
  const supabase = await createClient();
  const { data: application } = await supabase.from("applications").select("*").eq("id", applicationId).single();
  if (!application) notFound();

  const [
    { data: departments },
    { data: seniorManagers },
    { data: juniorManagers },
    { data: audienceMembers },
    { data: viewerCandidates },
    { data: responseViewers },
  ] =
    await Promise.all([
      supabase.from("departments").select("id, name").eq("is_active", true).order("name"),
      supabase
        .from("users")
        .select("id, full_name, department:departments!users_department_id_fkey(name)")
        .eq("role", "senior_manager")
        .eq("is_active", true)
        .order("full_name"),
      supabase
        .from("team_members")
        .select("id, full_name, team:teams(department:departments(name))")
        .eq("is_active", true)
        .order("full_name"),
      supabase.from("application_audience_members").select("team_member_id, user_id").eq("application_id", applicationId),
      supabase
        .from("users")
        .select("id, full_name, role, department:departments!users_department_id_fkey(name)")
        .in("role", ["senior_manager", "vice_president"])
        .eq("is_active", true)
        .order("full_name"),
      supabase.from("application_response_viewers").select("user_id").eq("application_id", applicationId),
    ]);

  const people = [
    ...(seniorManagers ?? []).map((sm) => ({
      type: "sm" as const,
      user_id: sm.id,
      full_name: sm.full_name,
      department_name: sm.department?.name ?? null,
    })),
    ...(juniorManagers ?? []).map((jm) => ({
      type: "jm" as const,
      team_member_id: jm.id,
      full_name: jm.full_name,
      department_name: jm.team?.department?.name ?? null,
    })),
  ];
  const initialSelectedKeys = (audienceMembers ?? []).map((m) =>
    m.user_id ? `sm:${m.user_id}` : `jm:${m.team_member_id}`,
  );

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/applications" />}>
          <ArrowLeft className="size-4" />
          Back to Applications
        </Button>
      </div>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{application.title}</h1>
        <p className="text-muted-foreground">Settings</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Application settings</CardTitle>
        </CardHeader>
        <CardContent>
          <ApplicationSettingsForm application={application} />
        </CardContent>
      </Card>

      <HeaderImageForm applicationId={applicationId} initialUrl={application.header_image_url} />

      <PublicLinkForm
        applicationId={applicationId}
        initialEnabled={application.public_link_enabled}
        initialToken={application.public_token}
        isPublished={application.is_published}
      />

      <AudienceForm
        applicationId={applicationId}
        departments={departments ?? []}
        people={people}
        initialAudienceType={application.audience_type}
        initialDepartmentId={application.audience_department_id}
        initialSelectedKeys={initialSelectedKeys}
      />

      <ResponseViewersForm
        applicationId={applicationId}
        candidates={(viewerCandidates ?? []).map((u) => ({
          id: u.id,
          full_name: u.full_name,
          role: u.role as "senior_manager" | "vice_president",
          department_name: u.department?.name ?? null,
        }))}
        initialSelectedIds={(responseViewers ?? []).map((v) => v.user_id)}
      />
    </div>
  );
}
