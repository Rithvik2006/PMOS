import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database.types";
import { personKey } from "@/lib/applications/outcome";

type SB = SupabaseClient<Database>;

export type SelectionRow = {
  submissionId: string;
  applicationId: string;
  person: string;
  userId: string | null;
  teamMemberId: string | null;
  submittedAt: string;
  outcome: string | null;
};

const PAGE = 1000;

// Every response the caller can read (RLS), with its outcome, for the
// selection-ratio rollups. Pages through so it isn't capped at the
// API's 1000-row limit.
export async function loadSelectionRows(
  supabase: SB,
  opts: { applicationIds?: string[]; submittedFrom?: string; submittedTo?: string } = {},
): Promise<SelectionRow[]> {
  if (opts.applicationIds && opts.applicationIds.length === 0) return [];
  const submissions: {
    id: string;
    application_id: string;
    user_id: string | null;
    team_member_id: string | null;
    respondent_email: string | null;
    submitted_at: string;
  }[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase
      .from("application_submissions")
      .select("id, application_id, user_id, team_member_id, respondent_email, submitted_at")
      .order("id")
      .range(from, from + PAGE - 1);
    if (opts.applicationIds) q = q.in("application_id", opts.applicationIds);
    if (opts.submittedFrom) q = q.gte("submitted_at", opts.submittedFrom);
    if (opts.submittedTo) q = q.lt("submitted_at", opts.submittedTo);
    const { data } = await q;
    submissions.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }

  const outcomes = new Map<string, string>();
  for (let from = 0; ; from += PAGE) {
    let q = supabase
      .from("application_submission_outcomes")
      .select("submission_id, outcome")
      .order("submission_id")
      .range(from, from + PAGE - 1);
    if (opts.applicationIds) q = q.in("application_id", opts.applicationIds);
    const { data } = await q;
    for (const o of data ?? []) outcomes.set(o.submission_id, o.outcome);
    if (!data || data.length < PAGE) break;
  }

  return submissions.map((s) => ({
    submissionId: s.id,
    applicationId: s.application_id,
    person: personKey(s),
    userId: s.user_id,
    teamMemberId: s.team_member_id,
    submittedAt: s.submitted_at,
    outcome: outcomes.get(s.id) ?? null,
  }));
}
