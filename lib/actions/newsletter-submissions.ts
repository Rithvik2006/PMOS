"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole, requireUser, UnauthorizedError } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { r2DeleteObject, R2_PRIVATE_BUCKET } from "@/lib/r2-client";
import { newsletterSubmissionSchema, SUBMITTER_TYPES } from "@/lib/validation/newsletter-submission";
import { parseOrThrow } from "@/lib/validation/parse";

// RLS (newsletter_submissions_insert) is the real gate on who can submit
// which type; these checks are just for clean error messages.
export async function createNewsletterSubmission(values: unknown) {
  const actor = await requireRole("vice_president", "senior_manager", "junior_manager");
  const parsed = parseOrThrow(newsletterSubmissionSchema, values);

  if (!SUBMITTER_TYPES[actor.role]?.includes(parsed.submission_type)) {
    throw new UnauthorizedError("Your role can't make this kind of submission.");
  }
  if (parsed.submission_type === "department_diary" && !actor.departmentIds.includes(parsed.department_id)) {
    throw new UnauthorizedError("You can only submit Department Diaries for your own department.");
  }
  // Photos must have been uploaded under this user's own storage prefix.
  if (parsed.photo_paths.some((p) => !p.startsWith(`${actor.id}/`))) {
    throw new UnauthorizedError();
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("newsletter_submissions")
    .insert({ ...parsed, created_by: actor.id })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "newsletter_submissions", recordId: data.id, action: "create", newValue: data });

  revalidatePath("/newsletters/submit");
  revalidatePath("/newsletters/console/submissions");
  return data;
}

export async function deleteNewsletterSubmission(id: string) {
  const actor = await requireUser();

  const supabase = await createClient();
  const { data: before } = await supabase.from("newsletter_submissions").select("*").eq("id", id).maybeSingle();
  if (!before) throw new Error("Submission not found");

  // .select() so an RLS-filtered delete (0 rows) surfaces as an error
  // instead of silently succeeding.
  const { data: deleted, error } = await supabase
    .from("newsletter_submissions")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) throw new Error(error.message);
  if (!deleted || deleted.length === 0) throw new UnauthorizedError();

  await Promise.allSettled(
    before.photo_paths.map((p) => r2DeleteObject(R2_PRIVATE_BUCKET, `newsletter-submissions/${p}`)),
  );

  await logActivity({ actor, module: "newsletter_submissions", recordId: id, action: "delete", previousValue: before });

  revalidatePath("/newsletters/submit");
  revalidatePath("/newsletters/console/submissions");
}
