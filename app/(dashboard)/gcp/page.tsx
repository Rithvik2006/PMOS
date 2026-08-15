import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AddGcpDialog, RemoveGcpButton } from "./gcp-dialogs";

export default async function GcpPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const canRemove = user.role === "administrator" || user.role === "pm_manager" || user.role === "vice_president";
  const canSubmit = user.role === "senior_manager" || user.role === "administrator" || user.role === "pm_manager";

  const supabase = await createClient();
  const { data: entries } = await supabase
    .from("gcp_entries")
    .select("*, submitted_by_user:users!gcp_entries_submitted_by_fkey(full_name), department:departments!gcp_entries_department_id_fkey(name)")
    .eq("is_active", true)
    .order("gcp_date", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Good Case Practices</h1>
          <p className="text-muted-foreground">
            {entries?.length ?? 0} entr{entries?.length === 1 ? "y" : "ies"}
          </p>
        </div>
        {canSubmit && <AddGcpDialog />}
      </div>

      {!entries || entries.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            No Good Case Practices submitted yet.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {entries.map((entry) => (
            <Card key={entry.id}>
              <CardHeader>
                <CardTitle>{entry.gcp_name}</CardTitle>
                <p className="text-sm text-muted-foreground">
                  {entry.submitted_by_user?.full_name} · {entry.department?.name} · {entry.gcp_date}
                </p>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {entry.about && (
                  <p>
                    <span className="font-medium">About: </span>
                    {entry.about}
                  </p>
                )}
                {entry.problem && (
                  <p>
                    <span className="font-medium">Problem: </span>
                    {entry.problem}
                  </p>
                )}
                {entry.explanation && (
                  <p>
                    <span className="font-medium">Explanation: </span>
                    {entry.explanation}
                  </p>
                )}
                {entry.drive_link && (
                  <p>
                    <a
                      href={entry.drive_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary underline"
                    >
                      Drive link
                    </a>
                  </p>
                )}
                {entry.additional_info && (
                  <p>
                    <span className="font-medium">More: </span>
                    {entry.additional_info}
                  </p>
                )}
                {canRemove && (
                  <div className="pt-2">
                    <RemoveGcpButton id={entry.id} />
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
