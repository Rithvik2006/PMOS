"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { newsletterFormSchema } from "@/lib/validation/newsletter";
import { parseOrThrow } from "@/lib/validation/parse";

const NEWSLETTER_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"] as const;

export async function createNewsletter(values: unknown) {
  const actor = await requireRole(...NEWSLETTER_MANAGER_ROLES);
  const parsed = parseOrThrow(newsletterFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("newsletters")
    .insert({
      department_id: parsed.department_id,
      title: parsed.title,
      issue_month: parsed.issue_month,
      thumbnail_url: parsed.thumbnail_url,
      pdf_url: parsed.pdf_url,
      created_by: actor.id,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "newsletters", recordId: data.id, action: "create", newValue: data });

  revalidatePath("/newsletters/console");
  revalidatePath("/newsletters");
  return data;
}

export async function updateNewsletter(id: string, values: unknown) {
  const actor = await requireRole(...NEWSLETTER_MANAGER_ROLES);
  const parsed = parseOrThrow(newsletterFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("newsletters").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("newsletters")
    .update({
      department_id: parsed.department_id,
      title: parsed.title,
      issue_month: parsed.issue_month,
      thumbnail_url: parsed.thumbnail_url,
      pdf_url: parsed.pdf_url,
      updated_by: actor.id,
    })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "newsletters",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/newsletters/console");
  revalidatePath("/newsletters");
  return data;
}

export async function deleteNewsletter(id: string) {
  const actor = await requireRole(...NEWSLETTER_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("newsletters").select("*").eq("id", id).single();
  if (!before) throw new Error("Newsletter not found");

  const { error } = await supabase.from("newsletters").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "newsletters", recordId: id, action: "delete", previousValue: before });

  revalidatePath("/newsletters/console");
  revalidatePath("/newsletters");
}
