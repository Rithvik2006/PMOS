import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { isOrgManager } from "@/lib/auth/guards";
import { canBeResponseViewer, getMyApplicationAudienceIds } from "@/lib/applications/access";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CreateApplicationDialog } from "./application-dialogs";
import { formatIST } from "@/lib/date";
import { loadSelectionRows } from "@/lib/applications/selection";
import { APPLICATION_OUTCOME_COLORS, APPLICATION_OUTCOME_LABELS, isApplicationOutcome, selectionStats } from "@/lib/applications/outcome";

function ResponsesButton({ applicationId }: { applicationId: string }) {
  return (
    <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/applications/${applicationId}/responses`} prefetch={false} />}>
      Responses
    </Button>
  );
}

export default async function ApplicationsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const canManage = isOrgManager(user);
  const canFill = user.role === "senior_manager" || user.role === "junior_manager";
  const canViewShared = canBeResponseViewer(user);
  if (!canManage && !canFill && !canViewShared) redirect("/dashboard");

  const supabase = await createClient();

  if (canManage) {
    const { data: applications } = await supabase
      .from("applications")
      .select("*")
      .order("created_at", { ascending: false });
    const selectionRows = await loadSelectionRows(supabase);
    const statsOf = (applicationId: string) => selectionStats(selectionRows.filter((r) => r.applicationId === applicationId));

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Internal Roles</h1>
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
            {applications.map((a) => {
              const stats = statsOf(a.id);
              return (
              <Card key={a.id}>
                <CardContent className="flex items-center justify-between gap-4 p-4">
                  <div>
                    <p className="font-medium">{a.title}</p>
                    <p className="text-muted-foreground text-sm">
                      {formatIST(a.start_at)} — {formatIST(a.end_at)}
                    </p>
                    {stats.applicants > 0 && (
                      <p className="text-muted-foreground text-xs">
                        {stats.applicants} applicant{stats.applicants === 1 ? "" : "s"} ·{" "}
                        {stats.marked ? (
                          <>
                            {stats.selected} selected ({stats.selectionRatio}%)
                            {stats.pending > 0 && ` · ${stats.pending} pending`}
                          </>
                        ) : (
                          "outcomes not marked yet"
                        )}
                      </p>
                    )}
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
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Applications an org manager shared the responses of with this SM/VP.
  const { data: sharedRows } = canViewShared
    ? await supabase
        .from("application_response_viewers")
        .select("application:applications(id, title, start_at, end_at)")
        .eq("user_id", user.id)
    : { data: [] };
  const sharedApplications = (sharedRows ?? [])
    .map((r) => r.application)
    .filter((a): a is NonNullable<typeof a> => !!a)
    .sort((a, b) => b.start_at.localeCompare(a.start_at));

  const sharedIds = new Set(sharedApplications.map((a) => a.id));

  // Shared forms listed on their own — for a Senior Manager, only the ones
  // they aren't also filling (those get a Responses button on their card).
  const renderSharedSection = (excludeIds: Set<string>) => {
    const rest = sharedApplications.filter((a) => !excludeIds.has(a.id));
    if (rest.length === 0) return null;
    return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold tracking-tight">Responses shared with you</h2>
      {rest.map((a) => (
        <Card key={a.id}>
          <CardContent className="flex items-center justify-between gap-4 p-4">
            <div>
              <p className="font-medium">{a.title}</p>
              <p className="text-muted-foreground text-sm">
                {formatIST(a.start_at)} — {formatIST(a.end_at)}
              </p>
            </div>
            <ResponsesButton applicationId={a.id} />
          </CardContent>
        </Card>
      ))}
    </div>
    );
  };

  if (!canFill) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Internal Roles</h1>
          <p className="text-muted-foreground">Application responses the org team has shared with you</p>
        </div>
        {renderSharedSection(new Set()) ?? (
          <Card>
            <CardContent className="text-muted-foreground p-6 text-sm">
              No application responses have been shared with you yet.
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  // Senior/Junior Manager view — only published applications they're in the
  // audience of, with their own status. RLS also returns forms whose
  // responses were merely shared with them, so filter to the audience.
  const [{ data: publishedApplications }, audienceIds] = await Promise.all([
    supabase.from("applications").select("*").eq("is_published", true).order("start_at", { ascending: false }),
    getMyApplicationAudienceIds(),
  ]);
  const applications = (publishedApplications ?? []).filter((a) => audienceIds === null || audienceIds.has(a.id));

  const appIds = (applications ?? []).map((a) => a.id);
  const submissionsQuery = supabase
    .from("application_submissions")
    .select("id, application_id, attempt_number, updated_at")
    .in("application_id", appIds.length > 0 ? appIds : ["00000000-0000-0000-0000-000000000000"]);
  const [{ data: mySubmissions }, { data: myOutcomes }] = await Promise.all([
    user.role === "junior_manager"
      ? submissionsQuery.eq("team_member_id", user.team_member_id ?? "")
      : submissionsQuery.eq("user_id", user.id),
    supabase.rpc("my_application_outcomes"),
  ]);
  // The outcome the org team marked on your response(s); with several
  // attempts, the most recently decided one.
  const outcomeByApp = new Map<string, { outcome: string; decidedAt: string }>();
  for (const o of myOutcomes ?? []) {
    const prev = outcomeByApp.get(o.application_id);
    if (isApplicationOutcome(o.outcome) && (!prev || o.decided_at > prev.decidedAt)) {
      outcomeByApp.set(o.application_id, { outcome: o.outcome, decidedAt: o.decided_at });
    }
  }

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
        <h1 className="text-2xl font-semibold tracking-tight">Internal Roles</h1>
        <p className="text-muted-foreground">Application forms released by the org team</p>
      </div>

      {applications.length === 0 ? (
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
                  {(() => {
                    const result = outcomeByApp.get(a.id);
                    if (!result || !isApplicationOutcome(result.outcome)) return null;
                    const color = APPLICATION_OUTCOME_COLORS[result.outcome];
                    return (
                      <div
                        className="flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm"
                        style={{ borderColor: color, background: `color-mix(in srgb, ${color} 10%, transparent)` }}
                      >
                        <span className="font-medium">Outcome:</span>
                        <span className="font-semibold" style={{ color }}>
                          {APPLICATION_OUTCOME_LABELS[result.outcome]}
                          {result.outcome === "selected" && " 🎉"}
                        </span>
                        <span className="text-muted-foreground text-xs">· {formatIST(result.decidedAt)}</span>
                      </div>
                    );
                  })()}
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" nativeButton={false} render={<Link href={`/applications/${a.id}/fill`} />}>
                      {count === 0 ? "Fill out" : "View / edit your response"}
                    </Button>
                    {sharedIds.has(a.id) && <ResponsesButton applicationId={a.id} />}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {renderSharedSection(new Set(applications.map((a) => a.id)))}
    </div>
  );
}
