"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { peerQuestionFormSchema, peerResponseFormSchema } from "@/lib/validation/rewards";
import { searchNominees, getActivePeerQuestions, type NomineeOption } from "@/lib/rewards-public-data";
import { parseOrThrow } from "@/lib/validation/parse";

const ORG_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"] as const;

// Thin action wrapper so the public (unauthenticated) nomination form's
// client component can call the server-only searchNominees helper.
export async function searchNomineesAction(query: string): Promise<NomineeOption[]> {
  if (query.trim().length < 2) return [];
  return searchNominees(query);
}

// No requireUser/requireRole here on purpose — this is the one write path
// in the app meant to be called by a visitor with no TEA account at all.
// Uses the service-role client directly (same trusted-server-code basis as
// notifications/activity-log), landing every submission as private
// (is_public defaults false) until an org manager reviews and publicizes
// it — never anon RLS.
//
// Failures come back as a value ({ error }) instead of a throw: Next.js
// replaces a thrown Error's message with a generic "Server Components render"
// one (React error #441) in production, so the visitor would never learn
// what to fix (e.g. an answer over the length limit).
export async function submitPeerRecognition(values: unknown): Promise<{ error: string | null }> {
  try {
    await insertPeerRecognition(values);
    return { error: null };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed to submit" };
  }
}

async function insertPeerRecognition(values: unknown) {
  const parsed = parseOrThrow(peerResponseFormSchema, values);

  // Required/choice validation lives here (not in the zod schema) since it
  // depends on the current set of active questions, which the form itself
  // fetched but a malicious client could bypass.
  const questions = await getActivePeerQuestions();
  for (const q of questions) {
    const answer = parsed.answers[q.id]?.trim() ?? "";
    if (q.is_required && !answer) {
      throw new Error(`"${q.question_text}" is required`);
    }
    if (q.question_type === "choice" && answer && !q.choices?.includes(answer)) {
      throw new Error(`"${q.question_text}" has an invalid answer`);
    }
  }

  const admin = createAdminClient();

  const { error } = await admin.from("peer_responses").insert({
    nominator_name: parsed.nominator_name,
    nominator_email: parsed.nominator_email || null,
    is_anonymous: parsed.is_anonymous,
    team_member_id: parsed.subject_type === "jm" ? parsed.team_member_id : null,
    user_id: parsed.subject_type === "sm" ? parsed.user_id : null,
    answers: parsed.answers,
  });
  if (error) throw new Error(error.message);
}

export async function createPeerQuestion(values: unknown) {
  const actor = await requireRole(...ORG_MANAGER_ROLES);
  const parsed = parseOrThrow(peerQuestionFormSchema, values);

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("peer_questions")
    .select("question_order")
    .order("question_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextOrder = (existing?.question_order ?? 0) + 1;

  const { data, error } = await supabase
    .from("peer_questions")
    .insert({
      question_text: parsed.question_text,
      helper_text: parsed.helper_text || null,
      question_type: parsed.question_type,
      is_required: parsed.is_required,
      choices: parsed.question_type === "choice" ? parsed.choices?.filter(Boolean) : null,
      question_order: nextOrder,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "peer_questions", recordId: data.id, action: "create", newValue: data });

  revalidatePath("/rewards/console/peer-questions");
  return data;
}

export async function updatePeerQuestion(id: string, values: unknown) {
  const actor = await requireRole(...ORG_MANAGER_ROLES);
  const parsed = parseOrThrow(peerQuestionFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("peer_questions").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("peer_questions")
    .update({
      question_text: parsed.question_text,
      helper_text: parsed.helper_text || null,
      question_type: parsed.question_type,
      is_required: parsed.is_required,
      choices: parsed.question_type === "choice" ? parsed.choices?.filter(Boolean) : null,
    })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "peer_questions", recordId: id, action: "update", previousValue: before, newValue: data });

  revalidatePath("/rewards/console/peer-questions");
  return data;
}

export async function togglePeerQuestionActive(id: string, isActive: boolean) {
  const actor = await requireRole(...ORG_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("peer_questions").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("peer_questions")
    .update({ is_active: isActive })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "peer_questions", recordId: id, action: "update", previousValue: before, newValue: data });

  revalidatePath("/rewards/console/peer-questions");
  return data;
}

export async function deletePeerQuestion(id: string) {
  const actor = await requireRole(...ORG_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("peer_questions").select("*").eq("id", id).single();

  const { error } = await supabase.from("peer_questions").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "peer_questions", recordId: id, action: "delete", previousValue: before });

  revalidatePath("/rewards/console/peer-questions");
}

export async function toggleResponsePublic(id: string, isPublic: boolean) {
  const actor = await requireRole(...ORG_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("peer_responses").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("peer_responses")
    .update({ is_public: isPublic })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "peer_responses", recordId: id, action: "update", previousValue: before, newValue: data });

  revalidatePath("/rewards/console/peer-questions");
  revalidatePath("/rewards/peer");
  return data;
}

export async function deletePeerResponse(id: string) {
  const actor = await requireRole(...ORG_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("peer_responses").select("*").eq("id", id).single();

  const { error } = await supabase.from("peer_responses").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "peer_responses", recordId: id, action: "delete", previousValue: before });

  revalidatePath("/rewards/console/peer-questions");
  revalidatePath("/rewards/peer");
}
