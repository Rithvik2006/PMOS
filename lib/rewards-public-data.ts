import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Backs the 4 public (no-login) reward pages. Runs entirely server-side via
// the service-role client — same "trusted server code, no anon RLS needed"
// basis as lib/notifications.ts / lib/activity-log.ts — so every function
// here must select only intentionally public-safe columns (name,
// department, points, photo) and never email/notes/rejection reasons.

export type LeaderboardMember = {
  id: string;
  full_name: string;
  subject_type: "jm" | "sm";
  department_name: string | null;
  total_points: number;
  entries_count: number;
};

export type LeaderboardDepartment = {
  id: string;
  name: string;
  total_points: number;
  member_count: number;
};

// Only "approved" entries ever count — a Senior Manager's pending award to
// their own Junior Manager doesn't show here until an org manager approves
// it, and a rejected one never does.
export async function getLeaderboard(period?: string | string[]): Promise<{
  members: LeaderboardMember[];
  departments: LeaderboardDepartment[];
}> {
  const admin = createAdminClient();

  let query = admin
    .from("reward_entries")
    .select("team_member_id, user_id, points, period")
    .eq("status", "approved");
  if (Array.isArray(period)) query = query.in("period", period);
  else if (period) query = query.eq("period", period);
  const { data: entries } = await query;

  const jmIds = [...new Set((entries ?? []).map((e) => e.team_member_id).filter((id): id is string => !!id))];
  const smIds = [...new Set((entries ?? []).map((e) => e.user_id).filter((id): id is string => !!id))];

  const [{ data: jms }, { data: sms }] = await Promise.all([
    jmIds.length > 0
      ? admin.from("team_members").select("id, full_name, team_id").in("id", jmIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string; team_id: string }[] }),
    smIds.length > 0
      ? admin.from("users").select("id, full_name, department_id").in("id", smIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string; department_id: string | null }[] }),
  ]);

  const teamIds = [...new Set((jms ?? []).map((m) => m.team_id))];
  const { data: teams } =
    teamIds.length > 0
      ? await admin.from("teams").select("id, department_id").in("id", teamIds)
      : { data: [] as { id: string; department_id: string | null }[] };
  const departmentIdByTeam = new Map((teams ?? []).map((t) => [t.id, t.department_id]));

  const allDepartmentIds = [
    ...new Set(
      [
        ...(jms ?? []).map((m) => departmentIdByTeam.get(m.team_id) ?? null),
        ...(sms ?? []).map((u) => u.department_id),
      ].filter((id): id is string => !!id),
    ),
  ];
  const { data: departments } =
    allDepartmentIds.length > 0
      ? await admin.from("departments").select("id, name").in("id", allDepartmentIds)
      : { data: [] as { id: string; name: string }[] };
  const departmentById = new Map((departments ?? []).map((d) => [d.id, d.name]));

  const jmById = new Map((jms ?? []).map((m) => [m.id, m]));
  const smById = new Map((sms ?? []).map((u) => [u.id, u]));

  const pointsByMember = new Map<string, number>();
  const entriesByMember = new Map<string, number>();
  const pointsByDepartment = new Map<string, number>();
  const membersByDepartment = new Map<string, Set<string>>();
  for (const e of entries ?? []) {
    const subjectId = e.team_member_id ?? e.user_id;
    if (!subjectId) continue;
    pointsByMember.set(subjectId, (pointsByMember.get(subjectId) ?? 0) + e.points);
    entriesByMember.set(subjectId, (entriesByMember.get(subjectId) ?? 0) + 1);

    const departmentId = e.team_member_id
      ? departmentIdByTeam.get(jmById.get(e.team_member_id)?.team_id ?? "")
      : smById.get(e.user_id!)?.department_id;
    if (departmentId) {
      pointsByDepartment.set(departmentId, (pointsByDepartment.get(departmentId) ?? 0) + e.points);
      if (!membersByDepartment.has(departmentId)) membersByDepartment.set(departmentId, new Set());
      membersByDepartment.get(departmentId)!.add(subjectId);
    }
  }

  const members: LeaderboardMember[] = [
    ...(jms ?? []).map((m) => ({
      id: m.id,
      full_name: m.full_name,
      subject_type: "jm" as const,
      department_name: departmentById.get(departmentIdByTeam.get(m.team_id) ?? "") ?? null,
      total_points: pointsByMember.get(m.id) ?? 0,
      entries_count: entriesByMember.get(m.id) ?? 0,
    })),
    ...(sms ?? []).map((u) => ({
      id: u.id,
      full_name: u.full_name,
      subject_type: "sm" as const,
      department_name: departmentById.get(u.department_id ?? "") ?? null,
      total_points: pointsByMember.get(u.id) ?? 0,
      entries_count: entriesByMember.get(u.id) ?? 0,
    })),
  ].sort((a, b) => b.total_points - a.total_points);

  const departmentTotals: LeaderboardDepartment[] = (departments ?? [])
    .map((d) => ({
      id: d.id,
      name: d.name,
      total_points: pointsByDepartment.get(d.id) ?? 0,
      member_count: membersByDepartment.get(d.id)?.size ?? 0,
    }))
    .sort((a, b) => b.total_points - a.total_points);

  return { members, departments: departmentTotals };
}

export type ActivePeerQuestion = {
  id: string;
  question_text: string;
  helper_text: string | null;
  question_type: "short_text" | "textarea" | "choice";
  is_required: boolean;
  choices: string[] | null;
};

export async function getActivePeerQuestions(): Promise<ActivePeerQuestion[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("peer_questions")
    .select("id, question_text, helper_text, question_type, is_required, choices")
    .eq("is_active", true)
    .order("question_order");
  return (data ?? []).map((q) => ({
    id: q.id,
    question_text: q.question_text,
    helper_text: q.helper_text,
    question_type: q.question_type,
    is_required: q.is_required,
    choices: (q.choices as string[] | null) ?? null,
  }));
}

export type PublicPeerResponse = {
  id: string;
  nominator_name: string;
  nominee_name: string;
  answers: Record<string, string>;
  created_at: string;
};

export async function getPublicPeerResponses(): Promise<PublicPeerResponse[]> {
  const admin = createAdminClient();
  const { data: responses } = await admin
    .from("peer_responses")
    .select("id, nominator_name, team_member_id, user_id, answers, created_at")
    .eq("is_public", true)
    .order("created_at", { ascending: false })
    .limit(100);

  const jmIds = [...new Set((responses ?? []).map((r) => r.team_member_id).filter((id): id is string => !!id))];
  const smIds = [...new Set((responses ?? []).map((r) => r.user_id).filter((id): id is string => !!id))];
  const [{ data: jms }, { data: sms }] = await Promise.all([
    jmIds.length > 0
      ? admin.from("team_members").select("id, full_name").in("id", jmIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
    smIds.length > 0
      ? admin.from("users").select("id, full_name").in("id", smIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
  ]);
  const jmById = new Map((jms ?? []).map((m) => [m.id, m.full_name]));
  const smById = new Map((sms ?? []).map((u) => [u.id, u.full_name]));

  return (responses ?? []).map((r) => ({
    id: r.id,
    nominator_name: r.nominator_name,
    nominee_name: (r.team_member_id ? jmById.get(r.team_member_id) : smById.get(r.user_id!)) ?? "—",
    answers: (r.answers as Record<string, string>) ?? {},
    created_at: r.created_at,
  }));
}

export type NomineeOption = { id: string; full_name: string; subject_type: "jm" | "sm" };

// Powers the public nomination form's person search — no login, so this
// can't use RLS-scoped "own team" style access; every active JM/SM is
// searchable, name only, nothing else.
export async function searchNominees(query: string): Promise<NomineeOption[]> {
  const admin = createAdminClient();
  const like = `%${query.trim()}%`;
  const [{ data: jms }, { data: sms }] = await Promise.all([
    admin.from("team_members").select("id, full_name").eq("is_active", true).ilike("full_name", like).limit(10),
    admin
      .from("users")
      .select("id, full_name")
      .eq("role", "senior_manager")
      .eq("is_active", true)
      .ilike("full_name", like)
      .limit(10),
  ]);
  return [
    ...(jms ?? []).map((m) => ({ id: m.id, full_name: m.full_name, subject_type: "jm" as const })),
    ...(sms ?? []).map((u) => ({ id: u.id, full_name: u.full_name, subject_type: "sm" as const })),
  ];
}
