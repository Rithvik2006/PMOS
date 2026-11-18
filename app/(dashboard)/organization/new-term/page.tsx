import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBackupStatus, listStoredFiles, listTables, RESET_PHRASE } from "@/lib/new-term";
import { NewTermSteps } from "./new-term-steps";

// Long enough for the reset itself, which runs as an action on this page.
export const maxDuration = 300;

const KEPT_ROLES = ["administrator", "lcp", "pm_manager"];

export default async function NewTermPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // 404 for everyone else, so the page isn't advertised.
  if (user.role !== "administrator") notFound();

  const admin = createAdminClient();
  const [tables, files, backups, { data: roles }, { data: lastReset }] = await Promise.all([
    listTables(),
    listStoredFiles(),
    getBackupStatus(),
    admin.from("users").select("role"),
    admin
      .from("term_reset_events")
      .select("actor_name, details, created_at")
      .eq("kind", "reset")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const loginsKept = (roles ?? []).filter((r) => KEPT_ROLES.includes(r.role)).length;
  const lastFailed = ((lastReset?.details as { filesFailed?: string[] } | undefined)?.filesFailed ?? []).length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">New Term</h1>
        <p className="text-muted-foreground">
          Download everything TEA holds, then clear it for the next term. Only Administrators can see this page.
        </p>
      </div>
      <NewTermSteps
        phrase={RESET_PHRASE}
        stats={{
          tables: tables.filter((t) => t.row_count > 0).length,
          rows: tables.reduce((n, t) => n + t.row_count, 0),
          logins: (roles ?? []).length,
          loginsKept,
          files: files.length,
          fileBytes: files.reduce((n, f) => n + f.size, 0),
        }}
        backups={backups}
        lastReset={lastReset ? { at: lastReset.created_at, by: lastReset.actor_name, filesFailed: lastFailed } : null}
      />
    </div>
  );
}
