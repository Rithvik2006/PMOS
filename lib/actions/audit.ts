"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole, requireUser } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import {
  auditCycleFormSchema,
  auditRequirementFormSchema,
  auditRequirementInstructionsSchema,
  auditRequirementEngagementTypesSchema,
  auditQuestionFormSchema,
  updateAuditQuestionFormSchema,
} from "@/lib/validation/audit";
import { parseOrThrow } from "@/lib/validation/parse";

const CYCLE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"] as const;

export async function createAuditCycle(values: unknown) {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);
  const parsed = parseOrThrow(auditCycleFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("audit_cycles")
    .insert({
      name: parsed.name,
      period: parsed.period,
      description: parsed.description,
      start_date: parsed.start_date,
      submission_deadline: parsed.submission_deadline,
      status: "draft",
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "audit_cycles", recordId: data.id, action: "create", newValue: data });

  revalidatePath("/audits");
  return data;
}

// Edits a cycle's name, period, description and submission window. Allowed in
// any status; the deadline and window take effect for everyone immediately
// (a Team Leader's personal deadline extension still overrides it).
export async function updateAuditCycle(id: string, values: unknown) {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);
  const parsed = parseOrThrow(auditCycleFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("audit_cycles").select("*").eq("id", id).single();
  if (!before) throw new Error("Audit cycle not found");

  const { data, error } = await supabase
    .from("audit_cycles")
    .update({
      name: parsed.name,
      period: parsed.period,
      description: parsed.description,
      start_date: parsed.start_date,
      submission_deadline: parsed.submission_deadline,
    })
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

// Lists every object under a storage prefix, recursing into subfolders —
// list() only returns one level at a time, and a folder entry is
// distinguished from a file by having no `id` (Supabase's convention).
async function listAllObjectPaths(
  supabase: Awaited<ReturnType<typeof createClient>>,
  bucket: string,
  prefix: string,
): Promise<string[]> {
  const { data, error } = await supabase.storage.from(bucket).list(prefix, { limit: 1000 });
  if (error || !data) return [];

  const paths: string[] = [];
  for (const entry of data) {
    const fullPath = `${prefix}/${entry.name}`;
    if (entry.id === null) {
      paths.push(...(await listAllObjectPaths(supabase, bucket, fullPath)));
    } else {
      paths.push(fullPath);
    }
  }
  return paths;
}

// Permanently deletes an audit cycle and everything under it — requirements,
// custom questions, every Team Leader's submissions/versions/results,
// resources, and exemptions all cascade via FK (see the audit_exemptions/
// audit_cycle_resources/audit_submissions migrations). The audit-files
// storage bucket has no FK to the cycle, so its objects are cleaned up
// separately here; a storage-cleanup failure doesn't block the DB delete —
// the visible data is what actually matters, an orphaned blob is harmless.
export async function deleteAuditCycle(id: string) {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before, error: beforeError } = await supabase.from("audit_cycles").select("*").eq("id", id).single();
  if (beforeError) throw new Error(beforeError.message);

  try {
    const paths = await listAllObjectPaths(supabase, "audit-files", id);
    if (paths.length > 0) {
      await supabase.storage.from("audit-files").remove(paths);
    }
  } catch {
    // Best-effort — see comment above.
  }

  const { error } = await supabase.from("audit_cycles").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "audit_cycles", recordId: id, action: "delete", previousValue: before });

  revalidatePath("/audits");
}

export async function addAuditRequirement(values: unknown) {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);
  const parsed = parseOrThrow(auditRequirementFormSchema, values);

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
  const parsed = parseOrThrow(auditRequirementInstructionsSchema, values);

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

// Sets which engagement types a Team Leader must have logged this cycle for
// the Engagement requirement to count as complete (empty = any engagement).
export async function updateAuditRequirementEngagementTypes(values: unknown) {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);
  const parsed = parseOrThrow(auditRequirementEngagementTypesSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("audit_requirements").select("*").eq("id", parsed.id).single();
  if (!before) throw new Error("Requirement not found");
  if (before.module_key !== "engagement") {
    throw new Error("Required engagement types only apply to the Engagement requirement");
  }

  const { data, error } = await supabase
    .from("audit_requirements")
    .update({ required_engagement_types: [...new Set(parsed.types)] })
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
  const parsed = parseOrThrow(auditQuestionFormSchema, values);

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
  const parsed = parseOrThrow(updateAuditQuestionFormSchema, values);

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
