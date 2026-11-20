import "server-only";
import { isOrgManager } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CurrentUser } from "@/lib/auth/session";

// Roles an org manager can share an application's responses with.
export const RESPONSE_VIEWER_ROLES = ["senior_manager", "vice_president"] as const;

export function canBeResponseViewer(user: Pick<CurrentUser, "role">) {
  return (RESPONSE_VIEWER_ROLES as readonly string[]).includes(user.role);
}

// Org managers see every application's responses; a Senior Manager or
// Vice President only those an org manager shared with them. Mirrors
// app.can_view_application_responses() in RLS, which is the real gate —
// this is for redirecting cleanly instead of rendering an empty page.
export async function canViewApplicationResponses(
  user: Pick<CurrentUser, "id" | "role" | "departments">,
  applicationId: string,
): Promise<boolean> {
  if (isOrgManager(user)) return true;
  if (!canBeResponseViewer(user)) return false;
  const supabase = await createClient();
  const { data } = await supabase
    .from("application_response_viewers")
    .select("application_id")
    .eq("application_id", applicationId)
    .eq("user_id", user.id)
    .maybeSingle();
  return !!data;
}

// Display names for the people behind a set of submissions. A shared
// viewer's own RLS scope on users/team_members doesn't cover everyone who
// answered, so this reads names (and only names) with the service role —
// call it only after canViewApplicationResponses() and with submissions
// that were themselves read through RLS.
type Submitter = {
  user_id: string | null;
  team_member_id: string | null;
  respondent_name?: string | null;
};

export async function getSubmitterNames(submissions: Submitter[]): Promise<(s: Submitter) => string> {
  const userIds = [...new Set(submissions.map((s) => s.user_id).filter((id): id is string => !!id))];
  const teamMemberIds = [...new Set(submissions.map((s) => s.team_member_id).filter((id): id is string => !!id))];
  const admin = createAdminClient();
  const [{ data: users }, { data: teamMembers }] = await Promise.all([
    userIds.length > 0 ? admin.from("users").select("id, full_name").in("id", userIds) : Promise.resolve({ data: [] }),
    teamMemberIds.length > 0
      ? admin.from("team_members").select("id, full_name").in("id", teamMemberIds)
      : Promise.resolve({ data: [] }),
  ]);
  const userNames = new Map((users ?? []).map((u) => [u.id, u.full_name]));
  const teamMemberNames = new Map((teamMembers ?? []).map((t) => [t.id, t.full_name]));
  return (s) =>
    (s.respondent_name && !s.team_member_id && !s.user_id ? s.respondent_name : undefined) ??
    (s.team_member_id ? teamMemberNames.get(s.team_member_id) : s.user_id ? userNames.get(s.user_id) : undefined) ?? "—";
}

// Whether the current user may fill this application — its audience rules
// only, never response sharing (app.is_in_application_audience() in RLS).
export async function isInApplicationAudience(applicationId: string): Promise<boolean> {
  const ids = await getMyApplicationAudienceIds();
  return ids === null || ids.has(applicationId);
}

// The caller's fillable application ids, or null when the lookup isn't
// available (database not yet migrated) — before the response-sharing
// migration, applications RLS is audience-only, so callers treat null as
// "whatever RLS returned is fillable".
export async function getMyApplicationAudienceIds(): Promise<Set<string> | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_application_audience_ids");
  if (error) return null;
  return new Set(data ?? []);
}
