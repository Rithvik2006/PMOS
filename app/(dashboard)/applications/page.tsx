import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { isOrgManager } from "@/lib/auth/guards";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CreateApplicationDialog } from "./application-dialogs";
import { formatIST } from "@/lib/date";

export default async function ApplicationsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const canManage = isOrgManager(user);
  const canFill = user.role === "senior_manager" || user.role === "junior_manager";
  if (!canManage && !canFill) redirect("/dashboard");

  const supabase = await createClient();

  if (canManage) {
    const { data: applications } = await supabase
      .from("applications")
      .select("*")
      .order("created_at", { ascending: false });

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">OC/CC Applications</h1>
            <p className="text-muted-foreground">Release application forms for Senior and Junior Managers to fill</p>
          </div>
          <CreateApplicationDialog />
        </div>

        {!applications || applications.length === 0 ? (
          <Card>
            <CardContent className="text-muted-foreground p-6 text-sm">No applications created yet.</CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {applications.map((a) => (
              <Card key={a.id}>
                <CardContent className="flex items-center justify-between gap-4 p-4">
                  <div>
                    <p className="font-medium">{a.title}</p>
                    <p className="text-muted-foreground text-sm">
                      {formatIST(a.start_at)} — {formatIST(a.end_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={a.is_published ? "success" : "outline"}>
                      {a.is_published ? "Published" : "Draft"}
                    </Badge>
                    <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/applications/${a.id}/build`} prefetch={false} />}>
                      Build
                    </Button>
                    <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/applications/${a.id}/settings`} prefetch={false} />}>
                      Settings
                    </Button>
                    <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/applications/${a.id}/responses`} prefetch={false} />}>
                      Responses
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Senior/Junior Manager view — only published applications, with their own status.
  const { data: applications } = await supabase
    .from("applications")
    .select("*")
    .eq("is_published", true)
    .order("start_at", { ascending: false });

  const appIds = (applications ?? []).map((a) => a.id);
  const submissionsQuery = supabase
    .from("application_submissions")
    .select("application_id, attempt_number, updated_at")
    .in("application_id", appIds.length > 0 ? appIds : ["00000000-0000-0000-0000-000000000000"]);
  const { data: mySubmissions } =
    user.role === "junior_manager"
      ? await submissionsQuery.eq("team_member_id", user.team_member_id ?? "")
      : await submissionsQuery.eq("user_id", user.id);

  const submissionCountByApp = new Map<string, number>();
  const lastUpdatedByApp = new Map<string, string>();
  for (const s of mySubmissions ?? []) {
    submissionCountByApp.set(s.application_id, (submissionCountByApp.get(s.application_id) ?? 0) + 1);
    const prev = lastUpdatedByApp.get(s.application_id);
    if (!prev || s.updated_at > prev) lastUpdatedByApp.set(s.application_id, s.updated_at);
  }

  const now = Date.now();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">OC/CC Applications</h1>
        <p className="text-muted-foreground">Application forms released by the org team</p>
      </div>

      {!applications || applications.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground p-6 text-sm">No applications are open right now.</CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {applications.map((a) => {
            const count = submissionCountByApp.get(a.id) ?? 0;
            const isOpen = now >= new Date(a.start_at).getTime() && now <= new Date(a.end_at).getTime();
            return (
              <Card key={a.id}>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between text-base">
                    {a.title}
                    <Badge variant={isOpen ? "success" : "outline"}>{isOpen ? "Open" : "Closed"}</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {a.description && <p className="text-sm">{a.description}</p>}
                  <p className="text-muted-foreground text-sm">
                    {formatIST(a.start_at)} — {formatIST(a.end_at)}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    {count === 0 ? "You haven't submitted yet." : `You've submitted ${count} time(s).`}
                  </p>
                  <Button size="sm" nativeButton={false} render={<Link href={`/applications/${a.id}/fill`} />}>
                    {count === 0 ? "Fill out" : "View / edit your response"}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
