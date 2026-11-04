"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole, requireUser, UnauthorizedError } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import {
  pdpCategoryFormSchema,
  pdpSubcategoryFormSchema,
  pdpResourceFormSchema,
  pdpCheckinQuestionFormSchema,
  pdpCheckinAnswersSchema,
  pdpQuizFormSchema,
  pdpQuizQuestionFormSchema,
  pdpQuizAnswersSchema,
  pdpCertificateTemplateFormSchema,
  pdpTaskFormSchema,
  pdpTaskSubmissionSchema,
  pdpTaskReviewSchema,
  pdpSessionAttendanceSchema,
  type PdpCertificateFontFamily,
} from "@/lib/validation/pdp-tribes";
import { gradePdpQuiz, type PdpQuizQuestionForGrading } from "@/lib/pdp-tribes/grading";
import { pdpQuizWindowState } from "@/lib/pdp-tribes/quiz-window";
import { generateCertificatePdf } from "@/lib/pdp-tribes/certificate";
import { getEffectiveTribeLeaderIds, isPdpCategoryResponsible } from "@/lib/pdp-tribes/access";
import { r2PutObject, r2PublicUrl, R2_PUBLIC_BUCKET } from "@/lib/r2-client";
import type { CurrentUser } from "@/lib/auth/session";
import type { Json } from "@/lib/types/database.types";
import { parseOrThrow } from "@/lib/validation/parse";

const PDP_TRIBE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"] as const;

function isBroadOrgManager(actor: Pick<CurrentUser, "role">) {
  return (
    actor.role === "administrator" ||
    actor.role === "pm_manager" ||
    actor.role === "lcp" ||
    actor.role === "vice_president"
  );
}

// Org manager, or one of the subcategory's effective tribe responsibles
// (its own overrides, falling back to the parent category's) — mirrors
// app.is_pdp_tribe_leader() in RLS.
async function assertTribeWriteAccess(actor: CurrentUser, subcategoryId: string) {
  if (isBroadOrgManager(actor)) return;
  if (actor.role !== "senior_manager") throw new UnauthorizedError();
  const supabase = await createClient();
  const leaderIds = await getEffectiveTribeLeaderIds(supabase, subcategoryId);
  if (!leaderIds.includes(actor.id)) throw new UnauthorizedError();
}

async function syncCategoryTribeLeaders(
  supabase: Awaited<ReturnType<typeof createClient>>,
  categoryId: string,
  userIds: string[],
) {
  const { error: delError } = await supabase
    .from("pdp_category_tribe_leaders")
    .delete()
    .eq("category_id", categoryId);
  if (delError) throw new Error(delError.message);
  if (userIds.length === 0) return;
  const { error: insError } = await supabase
    .from("pdp_category_tribe_leaders")
    .insert(userIds.map((user_id) => ({ category_id: categoryId, user_id })));
  if (insError) throw new Error(insError.message);
}

async function syncSubcategoryTribeLeaders(
  supabase: Awaited<ReturnType<typeof createClient>>,
  subcategoryId: string,
  userIds: string[],
) {
  const { error: delError } = await supabase
    .from("pdp_subcategory_tribe_leaders")
    .delete()
    .eq("subcategory_id", subcategoryId);
  if (delError) throw new Error(delError.message);
  if (userIds.length === 0) return;
  const { error: insError } = await supabase
    .from("pdp_subcategory_tribe_leaders")
    .insert(userIds.map((user_id) => ({ subcategory_id: subcategoryId, user_id })));
  if (insError) throw new Error(insError.message);
}

// Targeting for tasks/quiz questions/check-in questions: empty = visible to
// every enrolled JM, rows present = restricted to just those members.
async function syncTaskAssignments(
  supabase: Awaited<ReturnType<typeof createClient>>,
  taskId: string,
  teamMemberIds: string[],
) {
  const { error: delError } = await supabase.from("pdp_task_assignments").delete().eq("task_id", taskId);
  if (delError) throw new Error(delError.message);
  if (teamMemberIds.length === 0) return;
  const { error: insError } = await supabase
    .from("pdp_task_assignments")
    .insert(teamMemberIds.map((team_member_id) => ({ task_id: taskId, team_member_id })));
  if (insError) throw new Error(insError.message);
}

async function syncQuizQuestionAssignments(
  supabase: Awaited<ReturnType<typeof createClient>>,
  questionId: string,
  teamMemberIds: string[],
) {
  const { error: delError } = await supabase
    .from("pdp_quiz_question_assignments")
    .delete()
    .eq("question_id", questionId);
  if (delError) throw new Error(delError.message);
  if (teamMemberIds.length === 0) return;
  const { error: insError } = await supabase
    .from("pdp_quiz_question_assignments")
    .insert(teamMemberIds.map((team_member_id) => ({ question_id: questionId, team_member_id })));
  if (insError) throw new Error(insError.message);
}

async function syncCheckinQuestionAssignments(
  supabase: Awaited<ReturnType<typeof createClient>>,
  questionId: string,
  teamMemberIds: string[],
) {
  const { error: delError } = await supabase
    .from("pdp_checkin_question_assignments")
    .delete()
    .eq("question_id", questionId);
  if (delError) throw new Error(delError.message);
  if (teamMemberIds.length === 0) return;
  const { error: insError } = await supabase
    .from("pdp_checkin_question_assignments")
    .insert(teamMemberIds.map((team_member_id) => ({ question_id: questionId, team_member_id })));
  if (insError) throw new Error(insError.message);
}

// ---------- Global settings ----------

// A single org-wide switch: subcategories' own "published" flag only
// controls whether Junior Managers can see them (title/description/slot
// count); this gates whether they can actually claim a slot at all, across
// every category and subcategory at once.
export async function setPdpSlotClaimingEnabled(enabled: boolean) {
  const actor = await requireRole(...PDP_TRIBE_MANAGER_ROLES);
  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_settings").select("*").eq("id", 1).single();
  const { data, error } = await supabase
    .from("pdp_settings")
    .update({ slot_claiming_enabled: enabled, updated_by: actor.id })
    .eq("id", 1)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "pdp_settings",
    recordId: "1",
    action: "update",
    previousValue: before,
    newValue: data,
  });
  revalidatePath("/pdp-tribes");
  revalidatePath("/pdp-tribes/console");
  return data;
}

// ---------- Categories ----------

export async function createPdpCategory(values: unknown) {
  const actor = await requireRole(...PDP_TRIBE_MANAGER_ROLES);
  const parsed = parseOrThrow(pdpCategoryFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pdp_categories")
    .insert({
      title: parsed.title,
      description: parsed.description || null,
      is_published: parsed.is_published,
      created_by: actor.id,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  await syncCategoryTribeLeaders(supabase, data.id, parsed.tribe_responsible_ids);

  await logActivity({ actor, module: "pdp_categories", recordId: data.id, action: "create", newValue: data });
  revalidatePath("/pdp-tribes");
  revalidatePath("/pdp-tribes/console");
  return data;
}

export async function updatePdpCategory(id: string, values: unknown) {
  const actor = await requireRole(...PDP_TRIBE_MANAGER_ROLES);
  const parsed = parseOrThrow(pdpCategoryFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_categories").select("*").eq("id", id).single();
  const { data, error } = await supabase
    .from("pdp_categories")
    .update({
      title: parsed.title,
      description: parsed.description || null,
      is_published: parsed.is_published,
      updated_by: actor.id,
    })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  await syncCategoryTribeLeaders(supabase, id, parsed.tribe_responsible_ids);

  await logActivity({
    actor,
    module: "pdp_categories",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });
  revalidatePath("/pdp-tribes");
  revalidatePath("/pdp-tribes/console");
  return data;
}

export async function deletePdpCategory(id: string) {
  const actor = await requireRole(...PDP_TRIBE_MANAGER_ROLES);
  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_categories").select("*").eq("id", id).single();
  if (!before) throw new Error("Category not found");

  const { error } = await supabase.from("pdp_categories").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "pdp_categories", recordId: id, action: "delete", previousValue: before });
  revalidatePath("/pdp-tribes");
  revalidatePath("/pdp-tribes/console");
}

// ---------- Subcategories ----------

export async function createPdpSubcategory(values: unknown) {
  const actor = await requireRole(...PDP_TRIBE_MANAGER_ROLES);
  const parsed = parseOrThrow(pdpSubcategoryFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pdp_subcategories")
    .insert({
      category_id: parsed.category_id,
      title: parsed.title,
      description: parsed.description || null,
      slots: parsed.slots,
      pass_threshold_pct: parsed.pass_threshold_pct,
      certificate_template_id: parsed.certificate_template_id,
      is_published: parsed.is_published,
      created_by: actor.id,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  await syncSubcategoryTribeLeaders(supabase, data.id, parsed.tribe_responsible_ids);

  await logActivity({ actor, module: "pdp_subcategories", recordId: data.id, action: "create", newValue: data });
  revalidatePath("/pdp-tribes");
  revalidatePath("/pdp-tribes/console");
  return data;
}

export async function updatePdpSubcategory(id: string, values: unknown) {
  const actor = await requireRole(...PDP_TRIBE_MANAGER_ROLES);
  const parsed = parseOrThrow(pdpSubcategoryFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_subcategories").select("*").eq("id", id).single();
  const { data, error } = await supabase
    .from("pdp_subcategories")
    .update({
      category_id: parsed.category_id,
      title: parsed.title,
      description: parsed.description || null,
      slots: parsed.slots,
      pass_threshold_pct: parsed.pass_threshold_pct,
      certificate_template_id: parsed.certificate_template_id,
      is_published: parsed.is_published,
      updated_by: actor.id,
    })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  await syncSubcategoryTribeLeaders(supabase, id, parsed.tribe_responsible_ids);

  await logActivity({
    actor,
    module: "pdp_subcategories",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });
  revalidatePath("/pdp-tribes");
  revalidatePath("/pdp-tribes/console");
  return data;
}

export async function deletePdpSubcategory(id: string) {
  const actor = await requireRole(...PDP_TRIBE_MANAGER_ROLES);
  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_subcategories").select("*").eq("id", id).single();
  if (!before) throw new Error("Subcategory not found");

  const { error } = await supabase.from("pdp_subcategories").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "pdp_subcategories", recordId: id, action: "delete", previousValue: before });
  revalidatePath("/pdp-tribes");
  revalidatePath("/pdp-tribes/console");
}

// ---------- Resources ----------

export async function addPdpResource(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(pdpResourceFormSchema, values);
  await assertTribeWriteAccess(actor, parsed.subcategory_id);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pdp_resources")
    .insert({
      subcategory_id: parsed.subcategory_id,
      title: parsed.title,
      description: parsed.description || null,
      resource_type: parsed.resource_type,
      file_key: parsed.resource_type === "file" ? parsed.file_key || null : null,
      url: parsed.resource_type === "link" ? parsed.url || null : null,
      created_by: actor.id,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "pdp_resources", recordId: data.id, action: "create", newValue: data });
  revalidatePath(`/pdp-tribes/${parsed.subcategory_id}`);
  revalidatePath("/pdp-tribes/console");
  return data;
}

export async function removePdpResource(id: string, subcategoryId: string) {
  const actor = await requireUser();
  await assertTribeWriteAccess(actor, subcategoryId);

  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_resources").select("*").eq("id", id).single();
  const { error } = await supabase.from("pdp_resources").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "pdp_resources", recordId: id, action: "delete", previousValue: before });
  revalidatePath(`/pdp-tribes/${subcategoryId}`);
  revalidatePath("/pdp-tribes/console");
}

// ---------- Check-in questions ----------

export async function addPdpCheckinQuestion(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(pdpCheckinQuestionFormSchema, values);
  await assertTribeWriteAccess(actor, parsed.subcategory_id);

  const supabase = await createClient();
  const { count } = await supabase
    .from("pdp_checkin_questions")
    .select("id", { count: "exact", head: true })
    .eq("subcategory_id", parsed.subcategory_id);

  const { data, error } = await supabase
    .from("pdp_checkin_questions")
    .insert({
      subcategory_id: parsed.subcategory_id,
      question_text: parsed.question_text,
      help_text: parsed.help_text || null,
      is_published: parsed.is_published,
      question_order: count ?? 0,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  await syncCheckinQuestionAssignments(supabase, data.id, parsed.assigned_team_member_ids);

  await logActivity({ actor, module: "pdp_checkin_questions", recordId: data.id, action: "create", newValue: data });
  revalidatePath(`/pdp-tribes/${parsed.subcategory_id}`);
  revalidatePath("/pdp-tribes/console");
  return data;
}

export async function updatePdpCheckinQuestion(id: string, values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(pdpCheckinQuestionFormSchema, values);
  await assertTribeWriteAccess(actor, parsed.subcategory_id);

  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_checkin_questions").select("*").eq("id", id).single();
  const { data, error } = await supabase
    .from("pdp_checkin_questions")
    .update({
      question_text: parsed.question_text,
      help_text: parsed.help_text || null,
      is_published: parsed.is_published,
    })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  await syncCheckinQuestionAssignments(supabase, id, parsed.assigned_team_member_ids);

  await logActivity({
    actor,
    module: "pdp_checkin_questions",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });
  revalidatePath(`/pdp-tribes/${parsed.subcategory_id}`);
  revalidatePath("/pdp-tribes/console");
  return data;
}

export async function removePdpCheckinQuestion(id: string, subcategoryId: string) {
  const actor = await requireUser();
  await assertTribeWriteAccess(actor, subcategoryId);

  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_checkin_questions").select("*").eq("id", id).single();
  const { error } = await supabase.from("pdp_checkin_questions").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "pdp_checkin_questions", recordId: id, action: "delete", previousValue: before });
  revalidatePath(`/pdp-tribes/${subcategoryId}`);
  revalidatePath("/pdp-tribes/console");
}

// ---------- Quizzes ----------

// A subcategory can have several quizzes; questions and attempts belong to
// one. Throws unless the quiz exists and belongs to this subcategory, so a
// question can't be attached to another subcategory's quiz.
async function assertQuizInSubcategory(
  supabase: Awaited<ReturnType<typeof createClient>>,
  quizId: string,
  subcategoryId: string,
) {
  const { data } = await supabase.from("pdp_quizzes").select("subcategory_id").eq("id", quizId).maybeSingle();
  if (!data || data.subcategory_id !== subcategoryId) throw new Error("Quiz not found");
}

function quizFields(parsed: ReturnType<typeof pdpQuizFormSchema.parse>) {
  return {
    title: parsed.title,
    description: parsed.description || null,
    is_timed: parsed.is_timed,
    allow_retakes: parsed.allow_retakes,
    starts_at: parsed.is_timed ? parsed.starts_at : null,
    ends_at: parsed.is_timed ? parsed.ends_at : null,
  };
}

export async function createPdpQuiz(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(pdpQuizFormSchema, values);
  await assertTribeWriteAccess(actor, parsed.subcategory_id);

  const supabase = await createClient();
  const { count } = await supabase
    .from("pdp_quizzes")
    .select("id", { count: "exact", head: true })
    .eq("subcategory_id", parsed.subcategory_id);

  const { data, error } = await supabase
    .from("pdp_quizzes")
    .insert({
      subcategory_id: parsed.subcategory_id,
      ...quizFields(parsed),
      quiz_order: count ?? 0,
      created_by: actor.id,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "pdp_quizzes", recordId: data.id, action: "create", newValue: data });
  revalidatePath("/pdp-tribes/console");
  revalidatePath(`/pdp-tribes/${parsed.subcategory_id}`);
  return data;
}

export async function updatePdpQuiz(id: string, values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(pdpQuizFormSchema, values);
  await assertTribeWriteAccess(actor, parsed.subcategory_id);

  const supabase = await createClient();
  await assertQuizInSubcategory(supabase, id, parsed.subcategory_id);
  const { data: before } = await supabase.from("pdp_quizzes").select("*").eq("id", id).single();
  const { data, error } = await supabase
    .from("pdp_quizzes")
    .update({ ...quizFields(parsed), updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "pdp_quizzes", recordId: id, action: "update", previousValue: before, newValue: data });
  revalidatePath("/pdp-tribes/console");
  revalidatePath(`/pdp-tribes/${parsed.subcategory_id}`);
  return data;
}

// Deleting a quiz deletes its questions and everyone's attempts at it.
export async function removePdpQuiz(id: string, subcategoryId: string) {
  const actor = await requireUser();
  await assertTribeWriteAccess(actor, subcategoryId);

  const supabase = await createClient();
  await assertQuizInSubcategory(supabase, id, subcategoryId);
  const { data: before } = await supabase.from("pdp_quizzes").select("*").eq("id", id).single();
  const { error } = await supabase.from("pdp_quizzes").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "pdp_quizzes", recordId: id, action: "delete", previousValue: before });
  revalidatePath("/pdp-tribes/console");
  revalidatePath(`/pdp-tribes/${subcategoryId}`);
}

// ---------- Quiz questions ----------

export async function addPdpQuizQuestion(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(pdpQuizQuestionFormSchema, values);
  await assertTribeWriteAccess(actor, parsed.subcategory_id);

  const supabase = await createClient();
  await assertQuizInSubcategory(supabase, parsed.quiz_id, parsed.subcategory_id);
  const { count } = await supabase
    .from("pdp_quiz_questions")
    .select("id", { count: "exact", head: true })
    .eq("quiz_id", parsed.quiz_id);

  const { data, error } = await supabase
    .from("pdp_quiz_questions")
    .insert({
      subcategory_id: parsed.subcategory_id,
      quiz_id: parsed.quiz_id,
      question_text: parsed.question_text,
      question_type: parsed.question_type,
      options: parsed.options as Json,
      points: parsed.points,
      is_published: parsed.is_published,
      question_order: count ?? 0,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  await syncQuizQuestionAssignments(supabase, data.id, parsed.assigned_team_member_ids);

  await logActivity({ actor, module: "pdp_quiz_questions", recordId: data.id, action: "create", newValue: data });
  revalidatePath("/pdp-tribes/console");
  return data;
}

export async function updatePdpQuizQuestion(id: string, values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(pdpQuizQuestionFormSchema, values);
  await assertTribeWriteAccess(actor, parsed.subcategory_id);

  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_quiz_questions").select("*").eq("id", id).single();
  const { data, error } = await supabase
    .from("pdp_quiz_questions")
    .update({
      question_text: parsed.question_text,
      question_type: parsed.question_type,
      options: parsed.options as Json,
      points: parsed.points,
      is_published: parsed.is_published,
    })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  await syncQuizQuestionAssignments(supabase, id, parsed.assigned_team_member_ids);

  await logActivity({
    actor,
    module: "pdp_quiz_questions",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });
  revalidatePath("/pdp-tribes/console");
  return data;
}

export async function removePdpQuizQuestion(id: string, subcategoryId: string) {
  const actor = await requireUser();
  await assertTribeWriteAccess(actor, subcategoryId);

  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_quiz_questions").select("*").eq("id", id).single();
  const { error } = await supabase.from("pdp_quiz_questions").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "pdp_quiz_questions", recordId: id, action: "delete", previousValue: before });
  revalidatePath("/pdp-tribes/console");
}

// ---------- Tasks ----------

export async function addPdpTask(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(pdpTaskFormSchema, values);
  await assertTribeWriteAccess(actor, parsed.subcategory_id);

  const supabase = await createClient();
  const { count } = await supabase
    .from("pdp_tasks")
    .select("id", { count: "exact", head: true })
    .eq("subcategory_id", parsed.subcategory_id);

  const { data, error } = await supabase
    .from("pdp_tasks")
    .insert({
      subcategory_id: parsed.subcategory_id,
      title: parsed.title,
      description: parsed.description || null,
      is_published: parsed.is_published,
      task_order: count ?? 0,
      created_by: actor.id,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  await syncTaskAssignments(supabase, data.id, parsed.assigned_team_member_ids);

  await logActivity({ actor, module: "pdp_tasks", recordId: data.id, action: "create", newValue: data });
  revalidatePath("/pdp-tribes/console");
  return data;
}

export async function updatePdpTask(id: string, values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(pdpTaskFormSchema, values);
  await assertTribeWriteAccess(actor, parsed.subcategory_id);

  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_tasks").select("*").eq("id", id).single();
  const { data, error } = await supabase
    .from("pdp_tasks")
    .update({
      title: parsed.title,
      description: parsed.description || null,
      is_published: parsed.is_published,
    })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  await syncTaskAssignments(supabase, id, parsed.assigned_team_member_ids);

  await logActivity({
    actor,
    module: "pdp_tasks",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });
  revalidatePath("/pdp-tribes/console");
  return data;
}

export async function removePdpTask(id: string, subcategoryId: string) {
  const actor = await requireUser();
  await assertTribeWriteAccess(actor, subcategoryId);

  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_tasks").select("*").eq("id", id).single();
  const { error } = await supabase.from("pdp_tasks").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "pdp_tasks", recordId: id, action: "delete", previousValue: before });
  revalidatePath("/pdp-tribes/console");
}

// JM submits (or resubmits) a task — always lands as "submitted", clearing
// any prior review, since pdp_task_submissions_guard_write blocks a JM's
// own session from setting status to approved/rejected or touching the
// review fields directly.
export async function submitPdpTask(enrollmentId: string, taskId: string, values: unknown) {
  const actor = await requireRole("junior_manager");
  const teamMemberId = requireOwnTeamMemberId(actor);
  const parsed = parseOrThrow(pdpTaskSubmissionSchema, values);

  const supabase = await createClient();
  const { data: enrollment } = await supabase
    .from("pdp_enrollments")
    .select("id, subcategory_id, team_member_id")
    .eq("id", enrollmentId)
    .single();
  if (!enrollment || enrollment.team_member_id !== teamMemberId) throw new Error("Enrollment not found");

  const { data, error } = await supabase
    .from("pdp_task_submissions")
    .upsert(
      {
        task_id: taskId,
        enrollment_id: enrollmentId,
        status: "submitted",
        note: parsed.note || null,
        submitted_at: new Date().toISOString(),
        reviewed_by: null,
        reviewed_at: null,
        review_note: null,
      },
      { onConflict: "task_id,enrollment_id" },
    )
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "pdp_task_submissions", recordId: data.id, action: "create", newValue: data });
  revalidatePath(`/pdp-tribes/${enrollment.subcategory_id}`);
  return data;
}

export async function reviewPdpTaskSubmission(submissionId: string, values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(pdpTaskReviewSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("pdp_task_submissions")
    .select("*, task:pdp_tasks(subcategory_id)")
    .eq("id", submissionId)
    .single();
  if (!before || !before.task) throw new Error("Submission not found");
  await assertTribeWriteAccess(actor, before.task.subcategory_id);

  const { data, error } = await supabase
    .from("pdp_task_submissions")
    .update({
      status: parsed.status,
      review_note: parsed.review_note || null,
      reviewed_by: actor.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", submissionId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "pdp_task_submissions",
    recordId: submissionId,
    action: "update",
    previousValue: before,
    newValue: data,
  });
  revalidatePath("/pdp-tribes/console");
  return data;
}

// ---------- Certificate templates ----------

export async function createPdpCertificateTemplate(values: unknown) {
  const actor = await requireRole(...PDP_TRIBE_MANAGER_ROLES);
  const parsed = parseOrThrow(pdpCertificateTemplateFormSchema, values);

  const admin = createAdminClient();
  if (parsed.is_default) {
    await admin.from("pdp_certificate_templates").update({ is_default: false }).eq("is_default", true);
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pdp_certificate_templates")
    .insert({ ...parsed, created_by: actor.id })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "pdp_certificate_templates",
    recordId: data.id,
    action: "create",
    newValue: data,
  });
  revalidatePath("/pdp-tribes/console/certificate-templates");
  return data;
}

export async function updatePdpCertificateTemplate(id: string, values: unknown) {
  const actor = await requireRole(...PDP_TRIBE_MANAGER_ROLES);
  const parsed = parseOrThrow(pdpCertificateTemplateFormSchema, values);

  const admin = createAdminClient();
  if (parsed.is_default) {
    await admin.from("pdp_certificate_templates").update({ is_default: false }).eq("is_default", true).neq("id", id);
  }

  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_certificate_templates").select("*").eq("id", id).single();
  const { data, error } = await supabase
    .from("pdp_certificate_templates")
    .update(parsed)
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "pdp_certificate_templates",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });
  revalidatePath("/pdp-tribes/console/certificate-templates");
  return data;
}

export async function deletePdpCertificateTemplate(id: string) {
  const actor = await requireRole(...PDP_TRIBE_MANAGER_ROLES);
  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_certificate_templates").select("*").eq("id", id).single();
  if (!before) throw new Error("Template not found");

  const { error } = await supabase.from("pdp_certificate_templates").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "pdp_certificate_templates",
    recordId: id,
    action: "delete",
    previousValue: before,
  });
  revalidatePath("/pdp-tribes/console/certificate-templates");
}

// ---------- JM self-service ----------

function requireOwnTeamMemberId(actor: CurrentUser): string {
  if (actor.role !== "junior_manager" || !actor.team_member_id) {
    throw new Error("Only a Junior Manager with a login can do this.");
  }
  return actor.team_member_id;
}

export async function claimPdpSlot(subcategoryId: string) {
  const actor = await requireRole("junior_manager");
  const teamMemberId = requireOwnTeamMemberId(actor);

  const supabase = await createClient();
  const { data: settings } = await supabase.from("pdp_settings").select("slot_claiming_enabled").eq("id", 1).single();
  if (!settings?.slot_claiming_enabled) throw new Error("Slot claiming isn't open yet.");

  const { data: sub } = await supabase
    .from("pdp_subcategories")
    .select("id, is_published, title")
    .eq("id", subcategoryId)
    .single();
  if (!sub || !sub.is_published) throw new Error("This program isn't open for enrollment.");

  const { data, error } = await supabase
    .from("pdp_enrollments")
    .insert({ subcategory_id: subcategoryId, team_member_id: teamMemberId })
    .select()
    .single();
  if (error) {
    if (error.message.includes("No slots remaining")) throw new Error("No slots remaining — someone else just claimed the last one.");
    if (error.message.includes("duplicate key")) throw new Error("You can only be enrolled in one PDP Tribe subcategory at a time.");
    throw new Error(error.message);
  }

  await logActivity({ actor, module: "pdp_enrollments", recordId: data.id, action: "create", newValue: data });
  revalidatePath("/pdp-tribes");
  revalidatePath(`/pdp-tribes/${subcategoryId}`);
  return data;
}

export async function withdrawPdpEnrollment(enrollmentId: string) {
  const actor = await requireRole("junior_manager");
  const teamMemberId = requireOwnTeamMemberId(actor);

  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_enrollments").select("*").eq("id", enrollmentId).single();
  if (!before || before.team_member_id !== teamMemberId) throw new Error("Enrollment not found");

  const { data, error } = await supabase
    .from("pdp_enrollments")
    .update({ status: "withdrawn", withdrawn_at: new Date().toISOString() })
    .eq("id", enrollmentId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "pdp_enrollments",
    recordId: enrollmentId,
    action: "update",
    previousValue: before,
    newValue: data,
  });
  revalidatePath("/pdp-tribes");
  revalidatePath(`/pdp-tribes/${before.subcategory_id}`);
  return data;
}

// Org-manager-only — lets them free up a slot a JM claimed by mistake.
// Deliberately narrower than assertTribeWriteAccess: a tribe-responsible
// SM can review/certify within their own subcategory, but only an org
// manager can unassign someone from one, matching what was asked for.
export async function unassignPdpEnrollment(enrollmentId: string) {
  const actor = await requireRole(...PDP_TRIBE_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_enrollments").select("*").eq("id", enrollmentId).single();
  if (!before) throw new Error("Enrollment not found");

  const { data, error } = await supabase
    .from("pdp_enrollments")
    .update({ status: "withdrawn", withdrawn_at: new Date().toISOString() })
    .eq("id", enrollmentId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "pdp_enrollments",
    recordId: enrollmentId,
    action: "update",
    previousValue: before,
    newValue: data,
  });
  revalidatePath("/pdp-tribes");
  revalidatePath(`/pdp-tribes/${before.subcategory_id}`);
  revalidatePath("/pdp-tribes/console");
  return data;
}

// Tribe responsible's own tracking tick: has this JM joined (or been added
// to) the tribe's WhatsApp group.
export async function setPdpEnrollmentWhatsappJoined(enrollmentId: string, joined: boolean) {
  const actor = await requireUser();
  if (typeof joined !== "boolean") throw new Error("Invalid value");

  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_enrollments").select("*").eq("id", enrollmentId).single();
  if (!before) throw new Error("Enrollment not found");
  await assertTribeWriteAccess(actor, before.subcategory_id);

  const { data, error } = await supabase
    .from("pdp_enrollments")
    .update({ whatsapp_group_joined: joined })
    .eq("id", enrollmentId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "pdp_enrollments",
    recordId: enrollmentId,
    action: "update",
    previousValue: before,
    newValue: data,
  });
  revalidatePath(`/pdp-tribes/console`);
  return data;
}

export async function submitPdpCheckin(enrollmentId: string, answersInput: unknown) {
  const actor = await requireRole("junior_manager");
  const teamMemberId = requireOwnTeamMemberId(actor);
  const answers = parseOrThrow(pdpCheckinAnswersSchema, answersInput);

  const supabase = await createClient();
  const { data: enrollment } = await supabase
    .from("pdp_enrollments")
    .select("id, subcategory_id, team_member_id")
    .eq("id", enrollmentId)
    .single();
  if (!enrollment || enrollment.team_member_id !== teamMemberId) throw new Error("Enrollment not found");

  const { data, error } = await supabase
    .from("pdp_checkin_submissions")
    .insert({ enrollment_id: enrollmentId, answers: answers as Json })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "pdp_checkin_submissions", recordId: data.id, action: "create", newValue: data });
  revalidatePath(`/pdp-tribes/${enrollment.subcategory_id}`);
  return data;
}

// The quizzes of a subcategory a Junior Manager actually has to take — those
// with at least one published question visible to them (untargeted, or
// assigned to them) — each with just those questions.
async function quizzesForMember(
  supabase: Awaited<ReturnType<typeof createClient>>,
  subcategoryId: string,
  teamMemberId: string,
) {
  const { data: questions } = await supabase
    .from("pdp_quiz_questions")
    .select("id, quiz_id, question_type, options, points, assignments:pdp_quiz_question_assignments(team_member_id)")
    .eq("subcategory_id", subcategoryId)
    .eq("is_published", true)
    .order("question_order");
  const byQuiz = new Map<string, PdpQuizQuestionForGrading[]>();
  for (const q of questions ?? []) {
    if (q.assignments.length > 0 && !q.assignments.some((a) => a.team_member_id === teamMemberId)) continue;
    byQuiz.set(q.quiz_id, [...(byQuiz.get(q.quiz_id) ?? []), q as unknown as PdpQuizQuestionForGrading]);
  }
  return byQuiz;
}

export async function submitPdpQuizAttempt(enrollmentId: string, quizId: string, answersInput: unknown) {
  const actor = await requireRole("junior_manager");
  const teamMemberId = requireOwnTeamMemberId(actor);
  const answers = parseOrThrow(pdpQuizAnswersSchema, answersInput);

  const supabase = await createClient();
  const { data: enrollment } = await supabase
    .from("pdp_enrollments")
    .select("*, subcategory:pdp_subcategories(*)")
    .eq("id", enrollmentId)
    .single();
  if (!enrollment || enrollment.team_member_id !== teamMemberId) throw new Error("Enrollment not found");
  if (!enrollment.subcategory) throw new Error("Program not found");

  const { data: quiz } = await supabase.from("pdp_quizzes").select("*").eq("id", quizId).maybeSingle();
  if (!quiz || quiz.subcategory_id !== enrollment.subcategory_id) throw new Error("Quiz not found");
  const windowState = pdpQuizWindowState(quiz);
  if (windowState === "upcoming") throw new Error("This quiz hasn't opened yet.");
  if (windowState === "closed") throw new Error("This quiz has closed.");

  const { data: previousAttempts } = await supabase
    .from("pdp_quiz_attempts")
    .select("quiz_id, score, max_score, passed")
    .eq("enrollment_id", enrollmentId);
  const myAttempts = (previousAttempts ?? []).filter((a) => a.quiz_id === quizId);
  if (myAttempts.some((a) => a.passed)) throw new Error("You've already passed this quiz.");
  if (myAttempts.length > 0 && !quiz.allow_retakes) throw new Error("You've already taken this quiz.");

  const quizzes = await quizzesForMember(supabase, enrollment.subcategory_id, teamMemberId);
  const questions = quizzes.get(quizId);
  if (!questions || questions.length === 0) throw new Error("This quiz has no questions yet.");

  const grading = gradePdpQuiz(questions, answers, enrollment.subcategory.pass_threshold_pct);

  const { data: attempt, error } = await supabase
    .from("pdp_quiz_attempts")
    .insert({
      enrollment_id: enrollmentId,
      quiz_id: quizId,
      attempt_number: myAttempts.length + 1,
      answers: answers as Json,
      score: grading.score,
      max_score: grading.maxScore,
      passed: grading.passed,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "pdp_quiz_attempts", recordId: attempt.id, action: "create", newValue: attempt });

  // "Quiz passed" means every quiz this JM has to take is passed; the score
  // kept on the enrollment is the total of those passing attempts. A
  // system-computed state transition — written with the service-role client
  // (see pdp_enrollments_guard_update trigger, which blocks a JM's own
  // session from writing these fields directly). Informational only: the
  // tribe responsible/org manager still decides on the certificate via
  // certifyPdpEnrollment.
  const passedByQuiz = new Map<string, { score: number; max_score: number }>();
  for (const a of [...(previousAttempts ?? []), attempt]) if (a.passed) passedByQuiz.set(a.quiz_id, a);
  const allPassed = [...quizzes.keys()].every((id) => passedByQuiz.has(id));
  if (grading.passed && allPassed && enrollment.status === "in_progress") {
    const passing = [...quizzes.keys()].map((id) => passedByQuiz.get(id)!);
    const admin = createAdminClient();
    const { data: updatedEnrollment, error: updateError } = await admin
      .from("pdp_enrollments")
      .update({
        status: "quiz_passed",
        quiz_score: passing.reduce((sum, a) => sum + a.score, 0),
        quiz_max_score: passing.reduce((sum, a) => sum + a.max_score, 0),
        quiz_passed_at: new Date().toISOString(),
      })
      .eq("id", enrollmentId)
      .select()
      .single();
    if (updateError) throw new Error(updateError.message);

    await logActivity({
      actor,
      module: "pdp_enrollments",
      recordId: enrollmentId,
      action: "update",
      previousValue: enrollment,
      newValue: updatedEnrollment,
    });
  }

  revalidatePath(`/pdp-tribes/${enrollment.subcategory_id}`);
  return attempt;
}

// Tribe responsible/org manager's explicit decision to certify a JM —
// generates the certificate PDF and marks the enrollment certified,
// regardless of quiz/task state (that judgment already happened before
// this was called). Runs with the service-role client for the same reason
// as the quiz-pass transition above: this is a system-computed write the
// guard trigger blocks from a plain JM session, and the org
// manager/tribe-leader authorization already happened in assertTribeWriteAccess.
export async function certifyPdpEnrollment(enrollmentId: string) {
  const actor = await requireUser();
  const supabase = await createClient();
  const { data: enrollmentForAuth } = await supabase
    .from("pdp_enrollments")
    .select("subcategory_id")
    .eq("id", enrollmentId)
    .single();
  if (!enrollmentForAuth) throw new Error("Enrollment not found");
  await assertTribeWriteAccess(actor, enrollmentForAuth.subcategory_id);

  const admin = createAdminClient();
  const { data: enrollment } = await admin
    .from("pdp_enrollments")
    .select("*, subcategory:pdp_subcategories(*), team_member:team_members(full_name)")
    .eq("id", enrollmentId)
    .single();
  if (!enrollment || !enrollment.subcategory || !enrollment.team_member) {
    throw new Error("Could not load enrollment details to generate a certificate.");
  }

  let template = null;
  if (enrollment.subcategory.certificate_template_id) {
    const { data } = await admin
      .from("pdp_certificate_templates")
      .select("*")
      .eq("id", enrollment.subcategory.certificate_template_id)
      .maybeSingle();
    template = data;
  }
  if (!template) {
    const { data } = await admin.from("pdp_certificate_templates").select("*").eq("is_default", true).maybeSingle();
    template = data;
  }

  const pdfBytes = await generateCertificatePdf({
    template: template
      ? {
          background_image_url: template.background_image_url,
          name_x: template.name_x,
          name_y: template.name_y,
          name_font_size: template.name_font_size,
          name_font_family: template.name_font_family as PdpCertificateFontFamily,
          name_bold: template.name_bold,
          name_italic: template.name_italic,
          name_color: template.name_color,
          pdp_title_x: template.pdp_title_x,
          pdp_title_y: template.pdp_title_y,
          pdp_title_font_size: template.pdp_title_font_size,
          pdp_title_font_family: template.pdp_title_font_family as PdpCertificateFontFamily,
          pdp_title_bold: template.pdp_title_bold,
          pdp_title_italic: template.pdp_title_italic,
          pdp_title_color: template.pdp_title_color,
          page_width: template.page_width,
          page_height: template.page_height,
        }
      : null,
    jmName: enrollment.team_member.full_name,
    pdpTitle: enrollment.subcategory.title,
  });

  const key = `pdp-certificates/${enrollmentId}.pdf`;
  await r2PutObject(R2_PUBLIC_BUCKET, key, pdfBytes, "application/pdf");
  const certificateUrl = r2PublicUrl(key);

  const { data: updatedEnrollment, error: updateError } = await admin
    .from("pdp_enrollments")
    .update({
      status: "certified",
      certificate_url: certificateUrl,
      certificate_issued_at: new Date().toISOString(),
    })
    .eq("id", enrollmentId)
    .select()
    .single();
  if (updateError) throw new Error(updateError.message);

  await logActivity({
    actor,
    module: "pdp_enrollments",
    recordId: enrollmentId,
    action: "update",
    previousValue: enrollment,
    newValue: updatedEnrollment,
  });
  revalidatePath("/pdp-tribes/console");
  revalidatePath(`/pdp-tribes/${enrollment.subcategory_id}`);
  return updatedEnrollment;
}

// ---------- Tribe sessions ----------

// Who came to a PDP session, marked by its responsibles (or PDP managers):
// a subcategory session by that subcategory's responsibles, a whole-category
// session by any responsible in the category. Only people enrolled in it can
// be marked; saving the same person again overwrites their earlier mark.
export async function markPdpSessionAttendance(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(pdpSessionAttendanceSchema, values);

  const supabase = await createClient();
  const { data: event } = await supabase
    .from("calendar_events")
    .select("id, title, visibility, pdp_category_id, pdp_subcategory_id")
    .eq("id", parsed.calendar_event_id)
    .maybeSingle();
  if (!event || event.visibility !== "pdp_tribe") throw new Error("That isn't a PDP session.");

  let subIds: string[];
  if (event.pdp_subcategory_id) {
    await assertTribeWriteAccess(actor, event.pdp_subcategory_id);
    subIds = [event.pdp_subcategory_id];
  } else {
    const admin = createAdminClient();
    if (!isBroadOrgManager(actor) && !(await isPdpCategoryResponsible(admin, actor.id, event.pdp_category_id!))) {
      throw new UnauthorizedError();
    }
    const { data: subs } = await admin.from("pdp_subcategories").select("id").eq("category_id", event.pdp_category_id!);
    subIds = (subs ?? []).map((s) => s.id);
  }

  const { data: enrollments } = await createAdminClient()
    .from("pdp_enrollments")
    .select("team_member_id")
    .in("subcategory_id", subIds.length > 0 ? subIds : ["00000000-0000-0000-0000-000000000000"]);
  const enrolled = new Set((enrollments ?? []).map((e) => e.team_member_id));
  if (parsed.entries.some((e) => !enrolled.has(e.team_member_id))) {
    throw new Error("Only Junior Managers enrolled for this session can be marked.");
  }

  const now = new Date().toISOString();
  const { error } = await supabase.from("pdp_session_attendance").upsert(
    parsed.entries.map((e) => ({
      calendar_event_id: event.id,
      team_member_id: e.team_member_id,
      status: e.status,
      remarks: e.remarks || null,
      marked_by: actor.id,
      updated_at: now,
    })),
    { onConflict: "calendar_event_id,team_member_id" },
  );
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "pdp_session_attendance",
    recordId: event.id,
    action: "update",
    newValue: { session: event.title, attendance: parsed.entries },
  });

  revalidatePath("/pdp-tribes", "layout");
  return { marked: parsed.entries.length };
}
