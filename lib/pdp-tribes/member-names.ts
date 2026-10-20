import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type EnrolledMemberContact = { full_name: string; phone: string | null };

// Name and phone of the Junior Managers enrolled in a subcategory. A tribe
// responsible (Senior Manager) can read every enrollment in their tribe via
// app.is_pdp_tribe_leader(), but team_members RLS only lets them read their
// own team — so a JM from another team who picked the category came back
// blank. Reads just these two columns with the service role; call it only
// after the page has checked the viewer is an org manager or one of the
// subcategory's effective tribe leaders, with ids taken from enrollments
// that were themselves read through RLS.
export async function getEnrolledMemberContacts(teamMemberIds: string[]): Promise<Map<string, EnrolledMemberContact>> {
  const ids = [...new Set(teamMemberIds)];
  if (ids.length === 0) return new Map();
  const admin = createAdminClient();
  const { data } = await admin.from("team_members").select("id, full_name, phone").in("id", ids);
  return new Map((data ?? []).map((m) => [m.id, { full_name: m.full_name, phone: m.phone }]));
}

export async function getEnrolledMemberNames(teamMemberIds: string[]): Promise<Map<string, string>> {
  const contacts = await getEnrolledMemberContacts(teamMemberIds);
  return new Map([...contacts].map(([id, c]) => [id, c.full_name]));
}
