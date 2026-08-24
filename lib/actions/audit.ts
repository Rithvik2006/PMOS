"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole, requireUser } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import {
  auditCycleFormSchema,
  auditRequirementFormSchema,
  auditRequirementInstructionsSchema,
  auditQuestionFormSchema,
  updateAuditQuestionFormSchema,
} from "@/lib/validation/audit";

const CYCLE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"] as const;

export async function createAuditCycle(values: unknown) {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);
  const parsed = auditCycleFormSchema.parse(values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("audit_cycles")
    .insert({
      name: parsed.name,
      period: parsed.period,
      description: parsed.description,
      start_date: parsed.start_date,
      submission_deadline: parsed.submission_deadline,
      correction_window_start: parsed.correction_window_start,
      correction_window_end: parsed.correction_window_end,
      status: "draft",
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "audit_cycles", recordId: data.id, action: "create", newValue: data });

  revalidatePath("/audits");
  return data;
}

export async function setAuditCycleStatus(id: string, status: "draft" | "active" | "closed") {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("audit_cycles").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("audit_cycles")
    .update({ status })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "audit_cycles",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/audits");
  revalidatePath(`/audits/${id}`);
  return data;
}

export async function addAuditRequirement(values: unknown) {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);
  const parsed = auditRequirementFormSchema.parse(values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("audit_requirements")
    .insert({
      audit_cycle_id: parsed.audit_cycle_id,
      module_key: parsed.module_key,
      instructions: parsed.instructions || null,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "audit_requirements", recordId: data.id, action: "create", newValue: data });

  revalidatePath(`/audits/${parsed.audit_cycle_id}`);
  return data;
}

// Edits the optional "what exactly is needed" guidance on an
// already-checked module, without touching the module_key itself.
export async function updateAuditRequirementInstructions(values: unknown) {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);
  const parsed = auditRequirementInstructionsSchema.parse(values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("audit_requirements").select("*").eq("id", parsed.id).single();

  const { data, error } = await supabase
    .from("audit_requirements")
    .update({ instructions: parsed.instructions || null })
    .eq("id", parsed.id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "audit_requirements",
    recordId: parsed.id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath(`/audits/${parsed.audit_cycle_id}`);
  return data;
}

export async function removeAuditRequirement(id: string, cycleId: string) {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("audit_requirements").select("*").eq("id", id).single();
  const { error } = await supabase.from("audit_requirements").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "audit_requirements",
    recordId: id,
    action: "delete",
    previousValue: before,
  });

  revalidatePath(`/audits/${cycleId}`);
}

export async function addAuditQuestion(values: unknown) {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);
  const parsed = auditQuestionFormSchema.parse(values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("audit_questions")
    .insert({
      audit_cycle_id: parsed.audit_cycle_id,
      question_text: parsed.question_text,
      question_type: parsed.question_type,
      options: parsed.options,
      is_required: parsed.is_required,
      question_order: parsed.question_order,
      section_title: parsed.section_title || null,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "audit_questions", recordId: data.id, action: "create", newValue: data });

  revalidatePath(`/audits/${parsed.audit_cycle_id}`);
  return data;
}

// question_type isn't restricted from changing here even though a cycle
// may already have submissions answered against the old type — this is a
// deliberate admin footgun rather than added complexity, since existing
// `answers` JSON is already read generically regardless of shape.
export async function updateAuditQuestion(values: unknown) {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);
  const parsed = updateAuditQuestionFormSchema.parse(values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("audit_questions").select("*").eq("id", parsed.id).single();

  const { data, error } = await supabase
    .from("audit_questions")
    .update({
      question_text: parsed.question_text,
      question_type: parsed.question_type,
      options: parsed.options,
      is_required: parsed.is_required,
      question_order: parsed.question_order,
      section_title: parsed.section_title || null,
    })
    .eq("id", parsed.id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "audit_questions",
    recordId: parsed.id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath(`/audits/${parsed.audit_cycle_id}`);
  return data;
}

export async function removeAuditQuestion(id: string, cycleId: string) {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("audit_questions").select("*").eq("id", id).single();
  const { error } = await supabase.from("audit_questions").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "audit_questions",
    recordId: id,
    action: "delete",
    previousValue: before,
  });

  revalidatePath(`/audits/${cycleId}`);
}

// Any authenticated user may look up a cycle's requirements/questions —
// used by both the configure UI and the SM submission checklist.
export async function ensureViewerCanSeeAudits() {
  await requireUser();
}
