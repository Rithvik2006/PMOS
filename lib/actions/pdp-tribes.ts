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
  pdpQuizQuestionFormSchema,
  pdpQuizAnswersSchema,
  pdpCertificateTemplateFormSchema,
  type PdpCertificateFontFamily,
} from "@/lib/validation/pdp-tribes";
import { gradePdpQuiz, type PdpQuizQuestionForGrading } from "@/lib/pdp-tribes/grading";
import { generateCertificatePdf } from "@/lib/pdp-tribes/certificate";
import { getEffectiveTribeLeaderIds } from "@/lib/pdp-tribes/access";
import { r2PutObject, r2PublicUrl, R2_PUBLIC_BUCKET } from "@/lib/r2-client";
import type { CurrentUser } from "@/lib/auth/session";
import type { Json } from "@/lib/types/database.types";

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

// ---------- Categories ----------

export async function createPdpCategory(values: unknown) {
  const actor = await requireRole(...PDP_TRIBE_MANAGER_ROLES);
  const parsed = pdpCategoryFormSchema.parse(values);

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
  const parsed = pdpCategoryFormSchema.parse(values);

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
  const parsed = pdpSubcategoryFormSchema.parse(values);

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
  const parsed = pdpSubcategoryFormSchema.parse(values);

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
  const parsed = pdpResourceFormSchema.parse(values);
  await assertTribeWriteAccess(actor, parsed.subcategory_id);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pdp_resources")
    .insert({
      subcategory_id: parsed.subcategory_id,
      title: parsed.title,
      description: parsed.description || null,
      file_key: parsed.file_key,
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
  const parsed = pdpCheckinQuestionFormSchema.parse(values);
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
      question_order: count ?? 0,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "pdp_checkin_questions", recordId: data.id, action: "create", newValue: data });
  revalidatePath(`/pdp-tribes/${parsed.subcategory_id}`);
  revalidatePath("/pdp-tribes/console");
  return data;
}

export async function updatePdpCheckinQuestion(id: string, values: unknown) {
  const actor = await requireUser();
  const parsed = pdpCheckinQuestionFormSchema.parse(values);
  await assertTribeWriteAccess(actor, parsed.subcategory_id);

  const supabase = await createClient();
  const { data: before } = await supabase.from("pdp_checkin_questions").select("*").eq("id", id).single();
  const { data, error } = await supabase
    .from("pdp_checkin_questions")
    .update({ question_text: parsed.question_text, help_text: parsed.help_text || null })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);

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

// ---------- Quiz questions ----------

export async function addPdpQuizQuestion(values: unknown) {
  const actor = await requireUser();
  const parsed = pdpQuizQuestionFormSchema.parse(values);
  await assertTribeWriteAccess(actor, parsed.subcategory_id);

  const supabase = await createClient();
  const { count } = await supabase
    .from("pdp_quiz_questions")
    .select("id", { count: "exact", head: true })
    .eq("subcategory_id", parsed.subcategory_id);

  const { data, error } = await supabase
    .from("pdp_quiz_questions")
    .insert({
      subcategory_id: parsed.subcategory_id,
      question_text: parsed.question_text,
      question_type: parsed.question_type,
      options: parsed.options as Json,
      points: parsed.points,
      question_order: count ?? 0,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "pdp_quiz_questions", recordId: data.id, action: "create", newValue: data });
  revalidatePath("/pdp-tribes/console");
  return data;
}

export async function updatePdpQuizQuestion(id: string, values: unknown) {
  const actor = await requireUser();
  const parsed = pdpQuizQuestionFormSchema.parse(values);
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
    })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);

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

// ---------- Certificate templates ----------

export async function createPdpCertificateTemplate(values: unknown) {
  const actor = await requireRole(...PDP_TRIBE_MANAGER_ROLES);
  const parsed = pdpCertificateTemplateFormSchema.parse(values);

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
  const parsed = pdpCertificateTemplateFormSchema.parse(values);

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
    if (error.message.includes("duplicate key")) throw new Error("You're already enrolled in this program.");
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

export async function submitPdpCheckin(enrollmentId: string, answersInput: unknown) {
  const actor = await requireRole("junior_manager");
  const teamMemberId = requireOwnTeamMemberId(actor);
  const answers = pdpCheckinAnswersSchema.parse(answersInput);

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

export async function submitPdpQuizAttempt(enrollmentId: string, answersInput: unknown) {
  const actor = await requireRole("junior_manager");
  const teamMemberId = requireOwnTeamMemberId(actor);
  const answers = pdpQuizAnswersSchema.parse(answersInput);

  const supabase = await createClient();
  const { data: enrollment } = await supabase
    .from("pdp_enrollments")
    .select("*, subcategory:pdp_subcategories(*)")
    .eq("id", enrollmentId)
    .single();
  if (!enrollment || enrollment.team_member_id !== teamMemberId) throw new Error("Enrollment not found");
  if (!enrollment.subcategory) throw new Error("Program not found");

  const { data: questions } = await supabase
    .from("pdp_quiz_questions")
    .select("id, question_type, options, points")
    .eq("subcategory_id", enrollment.subcategory_id)
    .order("question_order");
  if (!questions || questions.length === 0) throw new Error("This program has no quiz configured yet.");

  const grading = gradePdpQuiz(
    questions as PdpQuizQuestionForGrading[],
    answers,
    enrollment.subcategory.pass_threshold_pct,
  );

  const { count } = await supabase
    .from("pdp_quiz_attempts")
    .select("id", { count: "exact", head: true })
    .eq("enrollment_id", enrollmentId);

  const { data: attempt, error } = await supabase
    .from("pdp_quiz_attempts")
    .insert({
      enrollment_id: enrollmentId,
      attempt_number: (count ?? 0) + 1,
      answers: answers as Json,
      score: grading.score,
      max_score: grading.maxScore,
      passed: grading.passed,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "pdp_quiz_attempts", recordId: attempt.id, action: "create", newValue: attempt });

  // Quiz pass/certificate issuance is a system-computed state transition —
  // written with the service-role client (see pdp_enrollments_guard_update
  // trigger, which blocks a JM's own session from writing these fields
  // directly) rather than the caller's own RLS-scoped client.
  if (grading.passed && enrollment.status === "in_progress") {
    const admin = createAdminClient();
    const { data: updatedEnrollment, error: updateError } = await admin
      .from("pdp_enrollments")
      .update({
        status: "quiz_passed",
        quiz_score: grading.score,
        quiz_max_score: grading.maxScore,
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

    await issuePdpCertificate(enrollmentId);
  }

  revalidatePath(`/pdp-tribes/${enrollment.subcategory_id}`);
  return attempt;
}

// Generates the certificate PDF and marks the enrollment certified. Runs
// entirely with the service-role client — see submitPdpQuizAttempt above.
async function issuePdpCertificate(enrollmentId: string) {
  const admin = createAdminClient();
  const { data: enrollment } = await admin
    .from("pdp_enrollments")
    .select("*, subcategory:pdp_subcategories(*), team_member:team_members(full_name)")
    .eq("id", enrollmentId)
    .single();
  if (!enrollment || !enrollment.subcategory || !enrollment.team_member) return;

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
          pdp_title_x: template.pdp_title_x,
          pdp_title_y: template.pdp_title_y,
          pdp_title_font_size: template.pdp_title_font_size,
          pdp_title_font_family: template.pdp_title_font_family as PdpCertificateFontFamily,
          pdp_title_bold: template.pdp_title_bold,
          pdp_title_italic: template.pdp_title_italic,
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

  await admin
    .from("pdp_enrollments")
    .update({
      status: "certified",
      certificate_url: certificateUrl,
      certificate_issued_at: new Date().toISOString(),
    })
    .eq("id", enrollmentId);
}
