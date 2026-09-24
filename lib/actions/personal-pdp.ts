"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser, isOrgManager } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { personalPdpFormSchema } from "@/lib/validation/personal-pdp";
import { parseOrThrow } from "@/lib/validation/parse";

function toPatch(values: ReturnType<typeof personalPdpFormSchema.parse>) {
  return {
    pdp_name: values.pdp_name,
    is_custom: values.is_custom,
    description: values.description || null,
    action_steps: values.action_steps || null,
    status: values.status,
    target_date: values.target_date || null,
    completion_percentage: values.completion_percentage,
  };
}

// Every Senior Manager manages up to 2 personal PDPs for themselves.
// RLS's personal_pdps_* policies already scope writes to
// user_id = current_user_id() (plus admin/pm_manager override), this
// action enforces the "at most 2 active PDPs" business rule and adds
// the activity-log wrapper.
export async function createPersonalPdp(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(personalPdpFormSchema, values);

  const supabase = await createClient();
  const { count } = await supabase
    .from("personal_pdps")
    .select("id", { count: "exact", head: true })
    .eq("user_id", actor.id)
    .eq("is_active", true);

  if ((count ?? 0) >= 2) {
    throw new Error("You can only have 2 active PDPs at a time. Complete or remove one first.");
  }

  const { data, error } = await supabase
    .from("personal_pdps")
    .insert({ user_id: actor.id, ...toPatch(parsed) })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "personal_pdps",
    recordId: data.id,
    action: "create",
    newValue: data,
  });

  revalidatePath("/pdp");
  return data;
}

// Org roles (admin/pm_manager/lcp) editing a PDP that isn't theirs counts
// as an overwrite of what the Senior Manager entered, and requires a
// reason recorded on the activity log.
export async function updatePersonalPdp(id: string, values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(personalPdpFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("personal_pdps").select("*").eq("id", id).single();

  const isOverride = !!before && before.user_id !== actor.id && isOrgManager(actor);
  if (isOverride && !parsed.override_reason) {
    throw new Error("A reason is required to overwrite a Team Leader's entry.");
  }

  const { data, error } = await supabase
    .from("personal_pdps")
    .update(toPatch(parsed))
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "personal_pdps",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
    reason: isOverride ? parsed.override_reason : null,
    teamLeaderId: isOverride ? before.user_id : null,
  });

  revalidatePath("/pdp");
  return data;
}

export async function removePersonalPdp(id: string, overrideReason?: string) {
  const actor = await requireUser();

  const supabase = await createClient();
  const { data: before } = await supabase.from("personal_pdps").select("*").eq("id", id).single();

  const isOverride = !!before && before.user_id !== actor.id && isOrgManager(actor);
  if (isOverride && !overrideReason) {
    throw new Error("A reason is required to overwrite a Team Leader's entry.");
  }

  const { data, error } = await supabase
    .from("personal_pdps")
    .update({ is_active: false })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "personal_pdps",
    recordId: id,
    action: "archive",
    previousValue: before,
    newValue: data,
    reason: isOverride ? overrideReason : null,
    teamLeaderId: isOverride ? before.user_id : null,
  });

  revalidatePath("/pdp");
  return data;
}
