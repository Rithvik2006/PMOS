"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOrgManager, requireRole, requireUser } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import {
  applicationFormSchema,
  applicationSectionFormSchema,
  applicationQuestionFormSchema,
  updateApplicationQuestionFormSchema,
  applicationResourceFormSchema,
  applicationAudienceFormSchema,
  applicationResponseViewersFormSchema,
  AUDIENCE_TYPES_WITH_DEPARTMENT,
  applicationAnswersSchema,
  QUESTION_TYPES_WITH_BRANCHING,
  BRANCH_NEXT,
  BRANCH_SUBMIT,
  type ApplicationAnswers,
} from "@/lib/validation/applications";
import type { Tables, Json } from "@/lib/types/database.types";
import { parseOrThrow } from "@/lib/validation/parse";
import { r2PublicUrl } from "@/lib/r2-client";
import { isInApplicationAudience } from "@/lib/applications/access";
import { APPLICATION_OUTCOME_LABELS, isApplicationOutcome } from "@/lib/applications/outcome";
import { createNotification } from "@/lib/notifications";
import { createAdminClient } from "@/lib/supabase/admin";

export async function createApplication(values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(applicationFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("applications")
    .insert({
      title: parsed.title,
      description: parsed.description || null,
      start_at: parsed.start_at,
      end_at: parsed.end_at,
      is_published: parsed.is_published,
      allow_multiple_submissions: parsed.allow_multiple_submissions,
      max_submissions_per_person: parsed.max_submissions_per_person,
      allow_edit_after_submit: parsed.allow_edit_after_submit,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  const { error: sectionError } = await supabase
    .from("application_sections")
    .insert({ application_id: data.id, title: "Section 1", section_order: 0 });
  if (sectionError) throw new Error(sectionError.message);

  await logActivity({ actor, module: "applications", recordId: data.id, action: "create", newValue: data });

  revalidatePath("/applications");
  return data;
}

export async function updateApplication(id: string, values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(applicationFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("applications").select("*").eq("id", id).single();
  if (!before) throw new Error("Application not found");

  const { data, error } = await supabase
    .from("applications")
    .update({
      title: parsed.title,
      description: parsed.description || null,
      start_at: parsed.start_at,
      end_at: parsed.end_at,
      is_published: parsed.is_published,
      allow_multiple_submissions: parsed.allow_multiple_submissions,
      max_submissions_per_person: parsed.max_submissions_per_person,
      allow_edit_after_submit: parsed.allow_edit_after_submit,
    })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "applications",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/applications");
  revalidatePath(`/applications/${id}`);
  revalidatePath(`/applications/${id}/settings`);
  return data;
}

// Who can see/fill this application. Replaces the whole
// application_audience_members set on every save (simplest correct
// approach for what's normally a short list) rather than diffing it.
export async function updateApplicationAudience(applicationId: string, values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(applicationAudienceFormSchema, values);
  if (parsed.application_id !== applicationId) throw new Error("Application mismatch");

  const supabase = await createClient();
  const { data: before } = await supabase.from("applications").select("*").eq("id", applicationId).single();
  if (!before) throw new Error("Application not found");

  const { data, error } = await supabase
    .from("applications")
    .update({
      audience_type: parsed.audience_type,
      audience_department_id: AUDIENCE_TYPES_WITH_DEPARTMENT.has(parsed.audience_type)
        ? parsed.audience_department_id
        : null,
    })
    .eq("id", applicationId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  const { error: deleteError } = await supabase
    .from("application_audience_members")
    .delete()
    .eq("application_id", applicationId);
  if (deleteError) throw new Error(deleteError.message);

  if (parsed.audience_type === "specific_people" && parsed.specific_people.length > 0) {
    const { error: insertError } = await supabase.from("application_audience_members").insert(
      parsed.specific_people.map((p) =>
        p.type === "sm"
          ? { application_id: applicationId, user_id: p.user_id, team_member_id: null }
          : { application_id: applicationId, team_member_id: p.team_member_id, user_id: null },
      ),
    );
    if (insertError) throw new Error(insertError.message);
  }

  await logActivity({
    actor,
    module: "applications",
    recordId: applicationId,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath(`/applications/${applicationId}/settings`);
  revalidatePath("/applications");
  return data;
}

// Who (besides org managers) can read every response to this application —
// only active Senior Managers and Vice Presidents. Same replace-the-set
// approach as the audience list.
export async function updateApplicationResponseViewers(applicationId: string, values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(applicationResponseViewersFormSchema, values);
  if (parsed.application_id !== applicationId) throw new Error("Application mismatch");
  const userIds = [...new Set(parsed.user_ids)];

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("application_response_viewers")
    .select("user_id")
    .eq("application_id", applicationId);

  if (userIds.length > 0) {
    const { data: eligible, error: eligibleError } = await supabase
      .from("users")
      .select("id")
      .in("id", userIds)
      .in("role", ["senior_manager", "vice_president"])
      .eq("is_active", true);
    if (eligibleError) throw new Error(eligibleError.message);
    if ((eligible ?? []).length !== userIds.length) {
      throw new Error("Responses can only be shared with active Senior Managers and Vice Presidents.");
    }
  }

  const { error: deleteError } = await supabase
    .from("application_response_viewers")
    .delete()
    .eq("application_id", applicationId);
  if (deleteError) throw new Error(deleteError.message);

  if (userIds.length > 0) {
    const { error: insertError } = await supabase
      .from("application_response_viewers")
      .insert(userIds.map((user_id) => ({ application_id: applicationId, user_id })));
    if (insertError) throw new Error(insertError.message);
  }

  await logActivity({
    actor,
    module: "applications",
    recordId: applicationId,
    action: "update",
    previousValue: { response_viewers: (before ?? []).map((v) => v.user_id) },
    newValue: { response_viewers: userIds },
  });

  revalidatePath(`/applications/${applicationId}/settings`);
  revalidatePath("/applications");
}

// Google-Forms-style banner. The URL must be one issued for this
// application (see getApplicationHeaderUploadUrl), never an arbitrary link.
export async function updateApplicationHeaderImage(applicationId: string, headerImageUrl: string | null) {
  const actor = await requireOrgManager();
  if (headerImageUrl !== null && !headerImageUrl.startsWith(r2PublicUrl(`application-headers/${applicationId}/`))) {
    throw new Error("Invalid header image.");
  }

  const supabase = await createClient();
  const { data: before } = await supabase.from("applications").select("*").eq("id", applicationId).single();
  if (!before) throw new Error("Application not found");

  const { data, error } = await supabase
    .from("applications")
    .update({ header_image_url: headerImageUrl })
    .eq("id", applicationId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "applications",
    recordId: applicationId,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath(`/applications/${applicationId}/settings`);
  revalidatePath(`/applications/${applicationId}/fill`);
  revalidatePath(`/applications/${applicationId}/responses`);
  return data;
}

export async function deleteApplication(id: string) {
  const actor = await requireOrgManager();

  const supabase = await createClient();
  const { data: before } = await supabase.from("applications").select("*").eq("id", id).single();
  if (!before) throw new Error("Application not found");

  const { error } = await supabase.from("applications").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "applications", recordId: id, action: "delete", previousValue: before });

  revalidatePath("/applications");
}

export async function addSection(values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(applicationSectionFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("application_sections")
    .insert({
      application_id: parsed.application_id,
      title: parsed.title,
      description: parsed.description || null,
      section_order: parsed.section_order,
      default_next: parsed.default_next,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "application_sections", recordId: data.id, action: "create", newValue: data });

  revalidatePath(`/applications/${parsed.application_id}/build`);
  return data;
}

export async function updateSection(id: string, values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(applicationSectionFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("application_sections").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("application_sections")
    .update({
      title: parsed.title,
      description: parsed.description || null,
      section_order: parsed.section_order,
      default_next: parsed.default_next,
    })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "application_sections",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath(`/applications/${parsed.application_id}/build`);
  return data;
}

export async function removeSection(id: string, applicationId: string) {
  const actor = await requireOrgManager();

  const supabase = await createClient();
  const { count } = await supabase
    .from("application_sections")
    .select("id", { count: "exact", head: true })
    .eq("application_id", applicationId);
  if ((count ?? 0) <= 1) throw new Error("An application needs at least one section.");

  const { data: before } = await supabase.from("application_sections").select("*").eq("id", id).single();
  const { error } = await supabase.from("application_sections").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "application_sections",
    recordId: id,
    action: "delete",
    previousValue: before,
  });

  revalidatePath(`/applications/${applicationId}/build`);
}

export async function addQuestion(values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(applicationQuestionFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("application_questions")
    .insert({
      application_id: parsed.application_id,
      section_id: parsed.section_id,
      question_text: parsed.question_text,
      help_text: parsed.help_text || null,
      question_type: parsed.question_type,
      options: parsed.options,
      is_required: parsed.is_required,
      question_order: parsed.question_order,
      branching: parsed.branching,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "application_questions", recordId: data.id, action: "create", newValue: data });

  revalidatePath(`/applications/${parsed.application_id}/build`);
  return data;
}

export async function updateQuestion(values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(updateApplicationQuestionFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("application_questions").select("*").eq("id", parsed.id).single();

  const { data, error } = await supabase
    .from("application_questions")
    .update({
      section_id: parsed.section_id,
      question_text: parsed.question_text,
      help_text: parsed.help_text || null,
      question_type: parsed.question_type,
      options: parsed.options,
      is_required: parsed.is_required,
      question_order: parsed.question_order,
      branching: parsed.branching,
    })
    .eq("id", parsed.id)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "application_questions",
    recordId: parsed.id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath(`/applications/${parsed.application_id}/build`);
  return data;
}

export async function removeQuestion(id: string, applicationId: string) {
  const actor = await requireOrgManager();

  const supabase = await createClient();
  const { data: before } = await supabase.from("application_questions").select("*").eq("id", id).single();
  const { error } = await supabase.from("application_questions").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "application_questions",
    recordId: id,
    action: "delete",
    previousValue: before,
  });

  revalidatePath(`/applications/${applicationId}/build`);
}

export async function addResource(values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(applicationResourceFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("application_resources")
    .insert({
      application_id: parsed.application_id,
      title: parsed.title,
      url: parsed.url || null,
      file_path: parsed.file_path || null,
      description: parsed.description || null,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "application_resources", recordId: data.id, action: "create", newValue: data });

  revalidatePath(`/applications/${parsed.application_id}/build`);
  return data;
}

export async function removeResource(id: string, applicationId: string) {
  const actor = await requireOrgManager();

  const supabase = await createClient();
  const { data: before } = await supabase.from("application_resources").select("*").eq("id", id).single();
  const { error } = await supabase.from("application_resources").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "application_resources",
    recordId: id,
    action: "delete",
    previousValue: before,
  });

  revalidatePath(`/applications/${applicationId}/build`);
}

// Resolves the current actor to their subject columns for a submission row
// — a Junior Manager answers as their team_member_id, a Senior Manager as
// their own user_id. Anyone else can't fill a form at all.
async function resolveSubject(actor: Awaited<ReturnType<typeof requireUser>>) {
  if (actor.role === "junior_manager") {
    if (!actor.team_member_id) throw new Error("Your account isn't linked to a team member record.");
    return { team_member_id: actor.team_member_id, user_id: null as string | null };
  }
  return { team_member_id: null as string | null, user_id: actor.id };
}

// Only required questions actually reachable via the branch the filler
// took should be enforced — replays the same section-to-section walk the
// fill form does client-side (per-question branching, falling back to a
// section's own default_next, falling back to document order) so a
// question inside a skipped branch never blocks submission.
async function computeVisitedSectionIds(
  supabase: Awaited<ReturnType<typeof createClient>>,
  applicationId: string,
  answers: ApplicationAnswers,
): Promise<Set<string>> {
  const [{ data: sections }, { data: questions }] = await Promise.all([
    supabase
      .from("application_sections")
      .select("id, section_order, default_next")
      .eq("application_id", applicationId)
      .order("section_order", { ascending: true }),
    supabase
      .from("application_questions")
      .select("id, section_id, question_type, branching")
      .eq("application_id", applicationId),
  ]);
  const orderedSections = sections ?? [];
  const questionsBySection = new Map<string, typeof questions>();
  for (const q of questions ?? []) {
    questionsBySection.set(q.section_id, [...(questionsBySection.get(q.section_id) ?? []), q]);
  }

  const visited = new Set<string>();
  let currentId: string | null = orderedSections[0]?.id ?? null;
  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const index = orderedSections.findIndex((s) => s.id === currentId);
    const section = orderedSections[index];
    const defaultNextId = orderedSections[index + 1]?.id ?? null;

    let target: string = defaultNextId ? BRANCH_NEXT : BRANCH_SUBMIT;
    let resolved = false;
    for (const q of questionsBySection.get(currentId) ?? []) {
      if (!QUESTION_TYPES_WITH_BRANCHING.has(q.question_type) || !q.branching) continue;
      const branching = q.branching as Record<string, string>;
      const answer = answers[q.id];
      if (typeof answer === "string" && answer in branching) {
        target = branching[answer];
        resolved = true;
        break;
      }
      if ("__default__" in branching) {
        target = branching.__default__;
        resolved = true;
        break;
      }
    }
    if (!resolved && section?.default_next) target = section.default_next;

    if (target === BRANCH_SUBMIT) break;
    currentId = target === BRANCH_NEXT ? defaultNextId : target;
  }
  return visited;
}

export async function submitApplication(applicationId: string, answersInput: unknown) {
  const actor = await requireRole("senior_manager", "junior_manager");
  const answers = parseOrThrow(applicationAnswersSchema, answersInput);
  const subject = await resolveSubject(actor);

  const supabase = await createClient();
  const { data: application } = await supabase.from("applications").select("*").eq("id", applicationId).single();
  if (!application) throw new Error("Application not found");
  if (!application.is_published) throw new Error("This application isn't open yet.");
  if (!(await isInApplicationAudience(applicationId))) throw new Error("This application isn't open to you.");

  const now = Date.now();
  if (now < new Date(application.start_at).getTime()) throw new Error("This application hasn't opened yet.");
  if (now > new Date(application.end_at).getTime()) throw new Error("This application has closed.");

  const visitedSectionIds = await computeVisitedSectionIds(supabase, applicationId, answers);
  const { data: questions } = await supabase
    .from("application_questions")
    .select("id, section_id, is_required")
    .eq("application_id", applicationId);
  const missingRequired = (questions ?? []).some((q) => {
    if (!q.is_required || !visitedSectionIds.has(q.section_id)) return false;
    const v = answers[q.id];
    if (Array.isArray(v)) return v.length === 0;
    return v === undefined || v === null || v === "";
  });
  if (missingRequired) throw new Error("Answer every required question before submitting.");

  const existingQuery = supabase
    .from("application_submissions")
    .select("id, attempt_number")
    .eq("application_id", applicationId)
    .order("attempt_number", { ascending: false })
    .limit(1);
  const { data: existing } =
    subject.team_member_id !== null
      ? await existingQuery.eq("team_member_id", subject.team_member_id)
      : await existingQuery.eq("user_id", subject.user_id!);

  const latest = existing?.[0] ?? null;
  if (latest) {
    if (!application.allow_multiple_submissions) {
      throw new Error("You've already submitted this application. Edit your existing response instead.");
    }
    if (
      application.max_submissions_per_person !== null &&
      latest.attempt_number >= application.max_submissions_per_person
    ) {
      throw new Error(`You can only submit this application ${application.max_submissions_per_person} time(s).`);
    }
  }

  const { data, error } = await supabase
    .from("application_submissions")
    .insert({
      application_id: applicationId,
      team_member_id: subject.team_member_id,
      user_id: subject.user_id,
      attempt_number: (latest?.attempt_number ?? 0) + 1,
      answers: answers as Json,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "application_submissions",
    recordId: data.id,
    action: "create",
    newValue: data,
  });

  revalidatePath(`/applications/${applicationId}/fill`);
  revalidatePath("/applications");
  return data;
}

export async function updateOwnSubmission(submissionId: string, answersInput: unknown) {
  const actor = await requireRole("senior_manager", "junior_manager");
  const answers = parseOrThrow(applicationAnswersSchema, answersInput);

  const supabase = await createClient();
  const { data: submission } = await supabase
    .from("application_submissions")
    .select("*")
    .eq("id", submissionId)
    .single();
  if (!submission) throw new Error("Response not found");

  const isOwner =
    (submission.team_member_id && submission.team_member_id === actor.team_member_id) ||
    (submission.user_id && submission.user_id === actor.id);
  if (!isOwner) throw new Error("You can only edit your own response.");

  const { data: application } = await supabase
    .from("applications")
    .select("*")
    .eq("id", submission.application_id)
    .single();
  if (!application) throw new Error("Application not found");
  if (!application.allow_edit_after_submit) throw new Error("Editing responses isn't allowed for this application.");

  const now = Date.now();
  if (now < new Date(application.start_at).getTime() || now > new Date(application.end_at).getTime()) {
    throw new Error("This application's window is closed.");
  }

  const { data, error } = await supabase
    .from("application_submissions")
    .update({ answers: answers as Json, updated_at: new Date().toISOString() })
    .eq("id", submissionId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "application_submissions",
    recordId: submissionId,
    action: "update",
    previousValue: submission,
    newValue: data,
  });

  revalidatePath(`/applications/${submission.application_id}/fill`);
  return data;
}

export type ApplicationSubmissionRow = Tables<"application_submissions">;

// What happened after this response (selected, not selected, ...). Org
// managers only; null clears it back to pending. The applicant sees the
// outcome (never the note) on their Internal Roles page and gets an in-app
// notification whenever it changes.
export async function setSubmissionOutcome(submissionId: string, outcome: string | null, note?: string | null) {
  const actor = await requireOrgManager();
  if (outcome !== null && !isApplicationOutcome(outcome)) throw new Error("Invalid outcome");
  const cleanNote = note?.trim() ? note.trim().slice(0, 500) : null;

  const supabase = await createClient();
  const { data: submission } = await supabase
    .from("application_submissions")
    .select("id, application_id, user_id, team_member_id, application:applications(title)")
    .eq("id", submissionId)
    .single();
  if (!submission) throw new Error("Response not found");

  const { data: before } = await supabase
    .from("application_submission_outcomes")
    .select("*")
    .eq("submission_id", submissionId)
    .maybeSingle();

  if (outcome === null) {
    const { error } = await supabase.from("application_submission_outcomes").delete().eq("submission_id", submissionId);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from("application_submission_outcomes").upsert({
      submission_id: submissionId,
      application_id: submission.application_id,
      outcome,
      note: cleanNote,
      decided_at: new Date().toISOString(),
      decided_by: actor.id,
    });
    if (error) throw new Error(error.message);
  }

  await logActivity({
    actor,
    module: "applications",
    recordId: submission.application_id,
    action: "update",
    previousValue: { submission_id: submissionId, outcome: before?.outcome ?? null, note: before?.note ?? null },
    newValue: { submission_id: submissionId, outcome, note: outcome === null ? null : cleanNote },
  });

  if (outcome !== null && outcome !== before?.outcome) {
    await notifyApplicant(submission, outcome);
  }

  revalidatePath(`/applications/${submission.application_id}/responses`);
  revalidatePath("/applications");
  revalidatePath("/analytics");
}

async function notifyApplicant(
  submission: { user_id: string | null; team_member_id: string | null; application: { title: string } | null },
  outcome: string,
) {
  // A Junior Manager's response is filed under their team-member record;
  // they get the notification only if they have a TEA login.
  let recipient = submission.user_id;
  if (!recipient && submission.team_member_id) {
    const { data } = await createAdminClient()
      .from("users")
      .select("id")
      .eq("team_member_id", submission.team_member_id)
      .eq("is_active", true)
      .maybeSingle();
    recipient = data?.id ?? null;
  }
  if (!recipient) return;
  const label = APPLICATION_OUTCOME_LABELS[outcome as keyof typeof APPLICATION_OUTCOME_LABELS] ?? outcome;
  const title = submission.application?.title ?? "your application";
  await createNotification({
    recipientUserId: recipient,
    title: outcome === "selected" ? `🎉 You've been selected — ${title}` : `Update on your application — ${title}`,
    body: `Outcome: ${label}`,
    linkUrl: "/applications",
  });
}
