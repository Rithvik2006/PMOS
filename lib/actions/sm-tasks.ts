"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole, requireUser } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { createNotification } from "@/lib/notifications";
import { smTaskFormSchema, smTvaFormSchema } from "@/lib/validation/sm-tasks";
import { parseOrThrow } from "@/lib/validation/parse";

const ASSIGNER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"] as const;

export async function createSmTask(values: unknown) {
  const actor = await requireRole(...ASSIGNER_ROLES);
  const parsed = parseOrThrow(smTaskFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sm_tasks")
    .insert({
      senior_manager_id: parsed.senior_manager_id,
      task_text: parsed.task_text,
      period_type: parsed.period_type,
      period_date: parsed.period_date,
      assigned_by: actor.id,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "sm_tasks",
    recordId: data.id,
    action: "create",
    newValue: data,
    teamLeaderId: parsed.senior_manager_id,
  });

  await createNotification({
    recipientUserId: parsed.senior_manager_id,
    title: "New task assigned",
    body: parsed.task_text,
    linkUrl: "/my-tasks",
  });

  revalidatePath("/tasks-to-sm");
  revalidatePath("/my-tasks");
  return data;
}

// The assigned Senior Manager (or PM Manager, who sits at the same tier
// under People Management) toggles their own task's completion; RLS scopes
// this to rows where senior_manager_id matches the caller.
export async function toggleSmTask(id: string, isCompleted: boolean) {
  const actor = await requireUser();

  const supabase = await createClient();
  const { data: before } = await supabase.from("sm_tasks").select("*").eq("id", id).single();
  if (!before) throw new Error("Task not found");

  const { data, error } = await supabase
    .from("sm_tasks")
    .update({ is_completed: isCompleted })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "sm_tasks",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/my-tasks");
  revalidatePath("/tasks-to-sm");
  return data;
}

export async function removeSmTask(id: string) {
  const actor = await requireRole(...ASSIGNER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("sm_tasks").select("*").eq("id", id).single();
  if (!before) throw new Error("Task not found");

  const { error } = await supabase.from("sm_tasks").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "sm_tasks",
    recordId: id,
    action: "delete",
    previousValue: before,
    teamLeaderId: before.senior_manager_id,
  });

  revalidatePath("/tasks-to-sm");
  revalidatePath("/my-tasks");
}

export async function upsertSmTva(values: unknown) {
  const actor = await requireRole(...ASSIGNER_ROLES);
  const parsed = parseOrThrow(smTvaFormSchema, values);

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("sm_tva_records")
    .select("*")
    .eq("senior_manager_id", parsed.senior_manager_id)
    .eq("parameter_name", parsed.parameter_name)
    .eq("period_type", parsed.period_type)
    .eq("period_date", parsed.period_date)
    .maybeSingle();

  const patch = { target: parsed.target, achieved: parsed.achieved };

  const { data, error } = existing
    ? await supabase.from("sm_tva_records").update(patch).eq("id", existing.id).select().single()
    : await supabase
        .from("sm_tva_records")
        .insert({
          senior_manager_id: parsed.senior_manager_id,
          parameter_name: parsed.parameter_name,
          period_type: parsed.period_type,
          period_date: parsed.period_date,
          assigned_by: actor.id,
          ...patch,
        })
        .select()
        .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "sm_tva_records",
    recordId: data.id,
    action: existing ? "update" : "create",
    previousValue: existing ?? null,
    newValue: data,
    teamLeaderId: parsed.senior_manager_id,
  });

  revalidatePath("/tasks-to-sm");
  revalidatePath("/my-tasks");
  return data;
}

export async function removeSmTva(id: string) {
  const actor = await requireRole(...ASSIGNER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("sm_tva_records").select("*").eq("id", id).single();
  if (!before) throw new Error("Record not found");

  const { error } = await supabase.from("sm_tva_records").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "sm_tva_records",
    recordId: id,
    action: "delete",
    previousValue: before,
    teamLeaderId: before.senior_manager_id,
  });

  revalidatePath("/tasks-to-sm");
  revalidatePath("/my-tasks");
}

