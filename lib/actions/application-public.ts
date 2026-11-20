"use server";

import { randomBytes, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { requireOrgManager } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/activity-log";
import { r2Client, r2DownloadUrl, R2_PRIVATE_BUCKET } from "@/lib/r2-client";
import { loadPublicApplication, publicUploadPrefix } from "@/lib/applications/public";
import { computeVisitedSectionIds } from "@/lib/applications/branching";
import type { ApplicationAnswers } from "@/lib/validation/applications";
import type { Json } from "@/lib/types/database.types";

// Internal Roles shared links: an org manager switches a form's link on,
// and anyone with the link can fill the form at /apply/<token> without a
// TEA login. The guest-facing actions below take the token, not an id, and
// check it every time.

function newPublicToken() {
  return randomBytes(18).toString("base64url");
}

export type PublicLinkState = { public_link_enabled: boolean; public_token: string | null };

// Switches the shared link on or off. The link is made the first time it's
// switched on and stays the same after that, until it's replaced.
export async function setApplicationPublicLink(applicationId: string, enabled: boolean): Promise<PublicLinkState> {
  const actor = await requireOrgManager();
  const supabase = await createClient();
  const { data: before } = await supabase
    .from("applications")
    .select("public_link_enabled, public_token")
    .eq("id", applicationId)
    .single();
  if (!before) throw new Error("Application not found");
  const { data, error } = await supabase
    .from("applications")
    .update({ public_link_enabled: !!enabled, public_token: before.public_token ?? newPublicToken() })
    .eq("id", applicationId)
    .select("public_link_enabled, public_token")
    .single();
  if (error) throw new Error(error.message);
  await logActivity({
    actor,
    module: "applications",
    recordId: applicationId,
    action: "update",
    previousValue: { public_link_enabled: before.public_link_enabled },
    newValue: { public_link_enabled: !!enabled },
  });
  revalidatePath(`/applications/${applicationId}/settings`);
  return data;
}

// A new link; the old one stops working straight away.
export async function regenerateApplicationPublicLink(applicationId: string): Promise<PublicLinkState> {
  const actor = await requireOrgManager();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("applications")
    .update({ public_token: newPublicToken() })
    .eq("id", applicationId)
    .select("public_link_enabled, public_token")
    .single();
  if (error) throw new Error(error.message);
  await logActivity({
    actor,
    module: "applications",
    recordId: applicationId,
    action: "update",
    newValue: { public_link: "replaced" },
  });
  revalidatePath(`/applications/${applicationId}/settings`);
  return data;
}

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

// A guest's file upload: a short-lived signed PUT into the form's private
// files, only for a file question on an open shared form, with the file's
// size fixed in the signature.
export async function getPublicApplicationUploadUrl(
  token: string,
  questionId: string,
  ext: string,
  contentType: string,
  size: number,
): Promise<{ url: string; key: string }> {
  const loaded = await loadPublicApplication(token);
  if (!loaded || loaded.state !== "open") throw new Error("This form isn't open.");
  if (!Number.isInteger(size) || size <= 0 || size > MAX_UPLOAD_BYTES) throw new Error("Files must be 25 MB or smaller.");
  const { data: question } = await createAdminClient()
    .from("application_questions")
    .select("id, question_type")
    .eq("id", questionId)
    .eq("application_id", loaded.application.id)
    .maybeSingle();
  if (!question || question.question_type !== "file_upload") throw new Error("This question doesn't take files.");
  const safeExt = /^[A-Za-z0-9]{1,10}$/.test(ext) ? ext.toLowerCase() : "bin";
  const key = `${publicUploadPrefix(loaded.application.id)}${randomUUID()}/${questionId}/${randomUUID()}.${safeExt}`;
  const url = await getSignedUrl(
    r2Client,
    new PutObjectCommand({
      Bucket: R2_PRIVATE_BUCKET,
      Key: `application-files/${key}`,
      ContentType: contentType || "application/octet-stream",
      ContentLength: size,
    }),
    { expiresIn: 300 },
  );
  return { url, key };
}

// Opening a file on the shared form: a guest's uploads (their keys are
// random) and the form's own resources only.
export async function getPublicApplicationFileUrl(
  token: string,
  key: string,
): Promise<{ url: string | null; error: string | null }> {
  const loaded = await loadPublicApplication(token);
  if (!loaded) return { url: null, error: "This form isn't available." };
  const id = loaded.application.id;
  let allowed = key.startsWith(publicUploadPrefix(id)) && !key.includes("..");
  if (!allowed) {
    const { data } = await createAdminClient()
      .from("application_resources")
      .select("id")
      .eq("application_id", id)
      .eq("file_path", key)
      .limit(1);
    allowed = (data ?? []).length > 0;
  }
  if (!allowed) return { url: null, error: "File not found" };
  try {
    return { url: await r2DownloadUrl(R2_PRIVATE_BUCKET, `application-files/${key}`), error: null };
  } catch (e) {
    return { url: null, error: e instanceof Error ? e.message : "Failed to load file" };
  }
}

const MAX_TEXT = 10_000;

// Keeps only answers to this form's questions, in the shape each question
// type takes.
function cleanAnswers(
  applicationId: string,
  questions: { id: string; question_type: string; options: Json | null }[],
  raw: Record<string, unknown>,
): ApplicationAnswers {
  const out: ApplicationAnswers = {};
  for (const q of questions) {
    const v = raw[q.id];
    if (v === undefined || v === null || v === "") continue;
    const options = Array.isArray(q.options) ? (q.options as string[]) : [];
    switch (q.question_type) {
      case "short_answer":
      case "long_answer":
      case "date":
        if (typeof v === "string" && v.trim()) out[q.id] = v.slice(0, MAX_TEXT);
        break;
      case "single_choice":
      case "dropdown":
        if (typeof v === "string" && options.includes(v)) out[q.id] = v;
        break;
      case "multiple_select":
        if (Array.isArray(v)) out[q.id] = [...new Set(v.filter((x): x is string => typeof x === "string" && options.includes(x)))];
        break;
      case "rating": {
        const max =
          q.options && typeof q.options === "object" && !Array.isArray(q.options)
            ? Number((q.options as { max?: number }).max ?? 5)
            : 5;
        if (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= max) out[q.id] = v;
        break;
      }
      case "file_upload":
        if (Array.isArray(v)) {
          out[q.id] = v
            .filter((k): k is string => typeof k === "string" && k.startsWith(publicUploadPrefix(applicationId)) && !k.includes(".."))
            .slice(0, 20);
        }
        break;
    }
  }
  return out;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// A response from someone filling the form through its shared link. They
// give a name and email instead of signing in; the email is what repeat
// submissions are counted by.
export async function submitPublicApplication(
  token: string,
  input: { name: unknown; email: unknown; answers: unknown },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 120) : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase().slice(0, 200) : "";
  if (!name) return { ok: false, error: "Enter your name." };
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Enter a valid email address." };
  if (!input.answers || typeof input.answers !== "object" || Array.isArray(input.answers)) {
    return { ok: false, error: "Something went wrong with your answers. Reload the page and try again." };
  }

  const loaded = await loadPublicApplication(token);
  if (!loaded) return { ok: false, error: "This link doesn't work any more." };
  if (loaded.state !== "open") return { ok: false, error: "This form isn't open right now." };
  const application = loaded.application;

  const admin = createAdminClient();
  const { data: questions } = await admin
    .from("application_questions")
    .select("id, section_id, question_type, options, is_required")
    .eq("application_id", application.id);
  const answers = cleanAnswers(application.id, questions ?? [], input.answers as Record<string, unknown>);

  const visited = await computeVisitedSectionIds(admin, application.id, answers);
  const missing = (questions ?? []).some((q) => {
    if (!q.is_required || !visited.has(q.section_id)) return false;
    const v = answers[q.id];
    return v === undefined || (Array.isArray(v) && v.length === 0);
  });
  if (missing) return { ok: false, error: "Answer every required question before submitting." };

  // Emails are stored lowercased, so an exact match finds every earlier one.
  const { count } = await admin
    .from("application_submissions")
    .select("id", { count: "exact", head: true })
    .eq("application_id", application.id)
    .eq("respondent_email", email);
  const previous = count ?? 0;
  if (previous > 0 && !application.allow_multiple_submissions) {
    return { ok: false, error: "A response from this email has already been submitted." };
  }
  if (previous > 0 && application.max_submissions_per_person !== null && previous >= application.max_submissions_per_person) {
    return { ok: false, error: `This form can only be submitted ${application.max_submissions_per_person} time(s) per person.` };
  }

  const { error } = await admin.from("application_submissions").insert({
    application_id: application.id,
    respondent_name: name,
    respondent_email: email,
    attempt_number: previous + 1,
    answers: answers as Json,
  });
  if (error) return { ok: false, error: "Couldn't save your response. Try again." };
  revalidatePath(`/applications/${application.id}/responses`);
  return { ok: true };
}
