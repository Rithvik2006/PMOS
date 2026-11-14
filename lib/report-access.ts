import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database.types";
import type { CurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

type SB = SupabaseClient<Database>;

// Whether Senior Managers may download their own team's report: an org-wide
// switch on the Department Reports page, off unless someone turns it on.
export async function isSmTeamReportEnabled(supabase: SB): Promise<boolean> {
  const { data } = await supabase.from("report_settings").select("sm_team_report_enabled").eq("id", 1).maybeSingle();
  return data?.sm_team_report_enabled ?? false;
}

// Who may download a report, and the client to build it with.
//
// Org managers get any department's or team's report through their own
// RLS client. A Senior Manager gets only the team they lead, only while
// the switch is on, and never a department report. Their own RLS scope
// doesn't cover everything the report totals (other people's rewards,
// strikes and applications), so once we've checked the team is theirs the
// report is built with the service role.
export async function reportDownloadAccess(
  user: CurrentUser,
  teamId: string | null,
): Promise<{ ok: true; supabase: SB } | { ok: false; status: 403; message: string }> {
  if (isOrgManager(user)) return { ok: true, supabase: await createClient() };
  const denied = { ok: false, status: 403, message: "Forbidden" } as const;
  if (user.role !== "senior_manager" || !teamId) return denied;

  const admin = createAdminClient();
  const [enabled, { data: team }] = await Promise.all([
    isSmTeamReportEnabled(admin),
    admin.from("teams").select("id").eq("id", teamId).eq("team_leader_id", user.id).eq("is_active", true).maybeSingle(),
  ]);
  if (!enabled) return { ok: false, status: 403, message: "Team report downloads are turned off for Senior Managers." };
  if (!team) return denied;
  return { ok: true, supabase: admin };
}
