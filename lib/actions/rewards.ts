"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { createNotification } from "@/lib/notifications";
import {
  awardPointsFormSchema,
  rewardTaskCategoryFormSchema,
  rewardTaskFormSchema,
  rewardTaskCsvRowSchema,
  rejectRewardEntryFormSchema,
  type RewardTaskImportResult,
} from "@/lib/validation/rewards";
import { parseOrThrow } from "@/lib/validation/parse";

const ORG_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"] as const;

// Awards points to a Junior Manager (Senior Manager only, own team — RLS
// enforces the "own team" part the same way createJuniorManagerLogin does)
// or a Senior Manager (org managers only, any SM org-wide — same
// unrestricted-by-department precedent as ASSIGNER_ROLES in sm-tasks.ts).
// A JM award always starts "pending"; an SM award is auto-approved.
//
// One submission can carry several items (e.g. 3 different tasks awarded to
// the same member at once) — each becomes its own reward_entries row so it
// can still be approved/rejected/deleted independently. subtract_mode flips
// every item's points negative (removing points instead of awarding them).
export async function awardPoints(values: unknown) {
  const actor = await requireRole("senior_manager", ...ORG_MANAGER_ROLES);
  const parsed = parseOrThrow(awardPointsFormSchema, values);

  if (parsed.subject_type === "jm" && actor.role !== "senior_manager") {
    throw new Error("Only a Senior Manager can award points to a Junior Manager");
  }
  if (parsed.subject_type === "sm" && actor.role === "senior_manager") {
    throw new Error("A Senior Manager can't award points to another Senior Manager");
  }

  const supabase = await createClient();

  const taskIds = [...new Set(parsed.items.map((i) => i.task_id).filter((id): id is string => id !== null))];
  const taskPointsById = new Map<string, number>();
  if (taskIds.length > 0) {
    const { data: tasks, error: tasksError } = await supabase
      .from("reward_tasks")
      .select("id, points_value")
      .in("id", taskIds);
    if (tasksError) throw new Error(tasksError.message);
    if ((tasks ?? []).length !== taskIds.length) throw new Error("One or more tasks were not found");
    for (const t of tasks ?? []) taskPointsById.set(t.id, t.points_value);
  }

  const status: "approved" | "pending" = parsed.subject_type === "sm" ? "approved" : "pending";
  const nowIso = new Date().toISOString();
  const sign = parsed.subtract_mode ? -1 : 1;
  // Every item in one submission shares a batch_id so the approvals queue
  // can review/approve/reject them together as a single member-wise
  // decision instead of one row per task.
  const batchId = crypto.randomUUID();

  const rows = parsed.items.map((item) => {
    const basePoints = item.task_id ? taskPointsById.get(item.task_id)! : item.manual_points!;
    return {
      team_member_id: parsed.subject_type === "jm" ? parsed.team_member_id : null,
      user_id: parsed.subject_type === "sm" ? parsed.user_id : null,
      task_id: item.task_id,
      multiplier: item.quantity,
      points: Math.round(basePoints * item.quantity) * sign,
      period: parsed.period,
      note: item.detail,
      photo_url: parsed.photo_path || null,
      status,
      batch_id: batchId,
      awarded_by: actor.id,
      reviewed_by: parsed.subject_type === "sm" ? actor.id : null,
      reviewed_at: parsed.subject_type === "sm" ? nowIso : null,
    };
  });

  const { data, error } = await supabase.from("reward_entries").insert(rows).select();
  if (error) throw new Error(error.message);

  for (const entry of data) {
    await logActivity({
      actor,
      module: "reward_entries",
      recordId: entry.id,
      action: "create",
      newValue: entry,
      teamLeaderId: parsed.subject_type === "sm" ? parsed.user_id : undefined,
    });
  }

  if (parsed.subject_type === "sm" && parsed.user_id) {
    const total = data.reduce((sum, e) => sum + e.points, 0);
    const details = parsed.items.map((i) => i.detail).join("; ");
    await createNotification({
      recipientUserId: parsed.user_id,
      title: total < 0 ? "Points were removed" : "You were awarded points",
      body: `${total >= 0 ? "+" : ""}${total} points — ${details}`,
      linkUrl: "/rewards/console",
    });
  }

  revalidatePath("/rewards/console");
  revalidatePath("/rewards/console/approvals");
  return data;
}

// Delete a single entry — org managers can delete any entry (e.g. an
// approved award that turned out to be a mistake); a Senior Manager can
// only delete their own still-pending submissions to their own team (RLS
// enforces both the "own team" and "still pending" parts).
export async function deleteRewardEntry(id: string) {
  const actor = await requireRole("senior_manager", ...ORG_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before, error: beforeError } = await supabase
    .from("reward_entries")
    .select("*")
    .eq("id", id)
    .single();
  if (beforeError) throw new Error(beforeError.message);

  const { error } = await supabase.from("reward_entries").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "reward_entries", recordId: id, action: "delete", previousValue: before });

  revalidatePath("/rewards/console");
  revalidatePath("/rewards/console/approvals");
}

// Approves every pending entry in one submission (a Senior Manager's
// award of possibly several tasks to one Junior Manager, all sharing a
// batch_id) as a single member-wise decision, rather than one click per
// task/category.
export async function approveRewardBatch(batchId: string) {
  const actor = await requireRole(...ORG_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before, error: beforeError } = await supabase
    .from("reward_entries")
    .select("*")
    .eq("batch_id", batchId);
  if (beforeError) throw new Error(beforeError.message);
  if (!before || before.length === 0) throw new Error("Submission not found");
  if (before.some((e) => e.status !== "pending")) throw new Error("This submission has already been reviewed");

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from("reward_entries")
    .update({ status: "approved", reviewed_by: actor.id, reviewed_at: nowIso })
    .eq("batch_id", batchId)
    .select();
  if (error) throw new Error(error.message);

  for (const entry of data) {
    await logActivity({
      actor,
      module: "reward_entries",
      recordId: entry.id,
      action: "update",
      previousValue: before.find((e) => e.id === entry.id),
      newValue: entry,
    });
  }

  const total = before.reduce((sum, e) => sum + e.points, 0);
  await notifyAwarder(supabase, before[0].awarded_by, "Points award approved", `${total >= 0 ? "+" : ""}${total} points was approved.`);

  revalidatePath("/rewards/console");
  revalidatePath("/rewards/console/approvals");
  return data;
}

export async function rejectRewardBatch(batchId: string, values: unknown) {
  const actor = await requireRole(...ORG_MANAGER_ROLES);
  const parsed = parseOrThrow(rejectRewardEntryFormSchema, values);

  const supabase = await createClient();
  const { data: before, error: beforeError } = await supabase
    .from("reward_entries")
    .select("*")
    .eq("batch_id", batchId);
  if (beforeError) throw new Error(beforeError.message);
  if (!before || before.length === 0) throw new Error("Submission not found");
  if (before.some((e) => e.status !== "pending")) throw new Error("This submission has already been reviewed");

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from("reward_entries")
    .update({
      status: "rejected",
      reviewed_by: actor.id,
      reviewed_at: nowIso,
      rejection_reason: parsed.reason,
    })
    .eq("batch_id", batchId)
    .select();
  if (error) throw new Error(error.message);

  for (const entry of data) {
    await logActivity({
      actor,
      module: "reward_entries",
      recordId: entry.id,
      action: "update",
      previousValue: before.find((e) => e.id === entry.id),
      newValue: entry,
      reason: parsed.reason,
    });
  }

  await notifyAwarder(supabase, before[0].awarded_by, "Points award rejected", parsed.reason);

  revalidatePath("/rewards/console");
  revalidatePath("/rewards/console/approvals");
  return data;
}

async function notifyAwarder(
  supabase: Awaited<ReturnType<typeof createClient>>,
  awardedBy: string,
  title: string,
  body: string,
) {
  const { data: awarder } = await supabase.from("users").select("role").eq("id", awardedBy).single();
  if (awarder?.role === "senior_manager") {
    await createNotification({ recipientUserId: awardedBy, title, body, linkUrl: "/rewards/console" });
  }
}

export async function createRewardTaskCategory(values: unknown) {
  const actor = await requireRole(...ORG_MANAGER_ROLES);
  const parsed = parseOrThrow(rewardTaskCategoryFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reward_task_categories")
    .insert({ name: parsed.name })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "reward_task_categories", recordId: data.id, action: "create", newValue: data });

  revalidatePath("/rewards/console/categories");
  return data;
}

export async function updateRewardTaskCategory(id: string, values: unknown) {
  const actor = await requireRole(...ORG_MANAGER_ROLES);
  const parsed = parseOrThrow(rewardTaskCategoryFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("reward_task_categories").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("reward_task_categories")
    .update({ name: parsed.name })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "reward_task_categories",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/rewards/console/categories");
  return data;
}

export async function deleteRewardTaskCategory(id: string) {
  const actor = await requireRole(...ORG_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("reward_task_categories").select("*").eq("id", id).single();

  const { error } = await supabase.from("reward_task_categories").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "reward_task_categories", recordId: id, action: "delete", previousValue: before });

  revalidatePath("/rewards/console/categories");
}

export async function createRewardTask(values: unknown) {
  const actor = await requireRole(...ORG_MANAGER_ROLES);
  const parsed = parseOrThrow(rewardTaskFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reward_tasks")
    .insert({ category_id: parsed.category_id, name: parsed.name, points_value: parsed.points_value })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "reward_tasks", recordId: data.id, action: "create", newValue: data });

  revalidatePath("/rewards/console/categories");
  return data;
}

export async function updateRewardTask(id: string, values: unknown) {
  const actor = await requireRole(...ORG_MANAGER_ROLES);
  const parsed = parseOrThrow(rewardTaskFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("reward_tasks").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("reward_tasks")
    .update({ category_id: parsed.category_id, name: parsed.name, points_value: parsed.points_value })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "reward_tasks",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/rewards/console/categories");
  return data;
}

export async function deleteRewardTask(id: string) {
  const actor = await requireRole(...ORG_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("reward_tasks").select("*").eq("id", id).single();

  const { error } = await supabase.from("reward_tasks").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "reward_tasks", recordId: id, action: "delete", previousValue: before });

  revalidatePath("/rewards/console/categories");
}

// Bulk CSV import — same two-step "parse, then resolve category name to
// id, then insert one row at a time reporting success/failure" shape as
// bulkCreateUsers in lib/actions/users.ts.
export async function bulkImportRewardTasks(rows: unknown[]): Promise<RewardTaskImportResult[]> {
  const actor = await requireRole(...ORG_MANAGER_ROLES);
  const supabase = await createClient();

  const { data: categories } = await supabase.from("reward_task_categories").select("id, name");
  const categoryIdByName = new Map((categories ?? []).map((c) => [c.name.trim().toLowerCase(), c.id]));

  const results: RewardTaskImportResult[] = [];
  for (let i = 0; i < rows.length; i++) {
    const rowNumber = i + 2; // header row is line 1
    try {
      const row = parseOrThrow(rewardTaskCsvRowSchema, rows[i]);
      const categoryId = row.category ? (categoryIdByName.get(row.category.trim().toLowerCase()) ?? null) : null;
      if (row.category && !categoryId) {
        throw new Error(`Unrecognized category "${row.category}"`);
      }

      const { data, error } = await supabase
        .from("reward_tasks")
        .insert({ category_id: categoryId, name: row.name, points_value: row.points_value })
        .select()
        .single();
      if (error) throw new Error(error.message);

      await logActivity({ actor, module: "reward_tasks", recordId: data.id, action: "create", newValue: data });
      results.push({ row: rowNumber, name: row.name, status: "success" });
    } catch (e) {
      results.push({
        row: rowNumber,
        name: typeof (rows[i] as Record<string, unknown>)?.name === "string" ? (rows[i] as { name: string }).name : "",
        status: "error",
        error_message: e instanceof Error ? e.message : "Invalid row",
      });
    }
  }

  revalidatePath("/rewards/console/categories");
  return results;
}
