"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOrgManager, requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { createNotification } from "@/lib/notifications";
import {
  awardPointsFormSchema,
  editRewardEntryFormSchema,
  rejectRewardEntryFormSchema,
} from "@/lib/validation/rewards";
import { parseOrThrow } from "@/lib/validation/parse";

const ORG_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"] as const;

// Awards points to a Junior Manager (Senior Manager only, own team — RLS
// enforces the "own team" part the same way createJuniorManagerLogin does)
// or a Senior Manager (org managers only, any SM org-wide — same
// unrestricted-by-department precedent as ASSIGNER_ROLES in sm-tasks.ts).
// A JM award always starts "pending"; an SM award is auto-approved — except
// a Senior Manager claiming points for themselves, which starts "pending"
// until an org manager approves it.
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
  if (parsed.subject_type === "sm" && actor.role === "senior_manager" && parsed.user_id !== actor.id) {
    throw new Error("A Senior Manager can only claim points for themselves, not another Senior Manager");
  }
  // A Senior Manager's own claim: tasks only, never "subtract".
  const isSelfClaim = parsed.subject_type === "sm" && actor.role === "senior_manager";
  if (isSelfClaim && parsed.subtract_mode) throw new Error("You can't remove points from yourself");

  if (actor.role === "senior_manager" && parsed.items.some((i) => i.metric_parameter_id === null)) {
    throw new Error("Senior Managers can only award points for tasks, not manual amounts");
  }

  const supabase = await createClient();

  // Tasks are RnR metric parameters: points come from the chosen band
  // (looked up here, never trusted from the client). A parameter with no
  // bands falls back to its max_points.
  const parameterIds = [
    ...new Set(parsed.items.map((i) => i.metric_parameter_id).filter((id): id is string => id !== null)),
  ];
  const parametersById = new Map<
    string,
    { name: string; max_points: number; bands: { points: number; label: string }[]; tabLabel: string }
  >();
  if (parameterIds.length > 0) {
    const { data: parameters, error: parametersError } = await supabase
      .from("rnr_metric_parameters")
      .select("id, name, max_points, bands, tab:rnr_metric_tabs(label)")
      .in("id", parameterIds);
    if (parametersError) throw new Error(parametersError.message);
    if ((parameters ?? []).length !== parameterIds.length) throw new Error("One or more tasks were not found");
    for (const p of parameters ?? []) {
      parametersById.set(p.id, {
        name: p.name,
        max_points: p.max_points,
        bands: (p.bands as { points: number; label: string }[] | null) ?? [],
        tabLabel: p.tab?.label ?? "",
      });
    }
  }

  // Resolves one item to its base points and a label that stays readable on
  // the entry even if the parameter is later renamed or deleted.
  function resolveTask(item: (typeof parsed.items)[number]) {
    if (!item.metric_parameter_id) return { basePoints: item.manual_points!, label: null };
    const parameter = parametersById.get(item.metric_parameter_id)!;
    const bandIndex = item.band_index ?? 0;
    if (parameter.bands.length === 0) {
      return { basePoints: parameter.max_points, label: `${parameter.tabLabel} — ${parameter.name}` };
    }
    const band = parameter.bands[bandIndex];
    if (!band) throw new Error(`"${parameter.name}" has no such point band`);
    const bandSuffix = parameter.bands.length > 1 ? ` (${band.label})` : "";
    return { basePoints: band.points, label: `${parameter.tabLabel} — ${parameter.name}${bandSuffix}` };
  }

  const autoApproved = parsed.subject_type === "sm" && !isSelfClaim;
  const status: "approved" | "pending" = autoApproved ? "approved" : "pending";
  const nowIso = new Date().toISOString();
  const sign = parsed.subtract_mode ? -1 : 1;
  // Every item in one submission shares a batch_id so the approvals queue
  // can review/approve/reject them together as a single member-wise
  // decision instead of one row per task.
  const batchId = crypto.randomUUID();

  const rows = parsed.items.map((item) => {
    const { basePoints, label } = resolveTask(item);
    return {
      team_member_id: parsed.subject_type === "jm" ? parsed.team_member_id : null,
      user_id: parsed.subject_type === "sm" ? parsed.user_id : null,
      metric_parameter_id: item.metric_parameter_id,
      task_label: label,
      multiplier: item.quantity,
      points: Math.round(basePoints * item.quantity) * sign,
      period: parsed.period,
      note: item.detail,
      photo_url: parsed.photo_path || null,
      status,
      batch_id: batchId,
      awarded_by: actor.id,
      reviewed_by: autoApproved ? actor.id : null,
      reviewed_at: autoApproved ? nowIso : null,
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

  if (autoApproved && parsed.user_id) {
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

// Edits an already-awarded points entry. Org managers can edit entries awarded
// to a Senior Manager; a Senior Manager can edit their own still-pending awards
// to their Junior Managers (once an org manager approves them they're locked —
// the reward_entries_update* RLS policies enforce both). Points are set
// directly, so a "+3 → +5" fix is just a new total; the multiplier and task
// label are left as they were. Returned as { error } rather than thrown, since
// production hides a thrown message behind a generic error.
export async function updateRewardEntry(id: string, values: unknown): Promise<{ error: string | null }> {
  try {
    const actor = await requireRole("senior_manager", ...ORG_MANAGER_ROLES);
    const parsed = parseOrThrow(editRewardEntryFormSchema, values);

    const supabase = await createClient();
    const { data: before, error: beforeError } = await supabase
      .from("reward_entries")
      .select("*")
      .eq("id", id)
      .single();
    if (beforeError) throw new Error(beforeError.message);
    if (actor.role === "senior_manager") {
      const ownSelfClaim = before.user_id === actor.id && before.awarded_by === actor.id;
      if ((!before.team_member_id && !ownSelfClaim) || before.awarded_by !== actor.id) {
        throw new Error("You can only edit points you awarded to your own Junior Managers or claimed yourself");
      }
      if (before.status !== "pending") {
        throw new Error("This award has already been reviewed, so it can't be edited");
      }
    } else if (!before.user_id) {
      throw new Error("Only Senior Manager entries can be edited here");
    }

    const { data, error } = await supabase
      .from("reward_entries")
      .update({ points: parsed.points, note: parsed.note, period: parsed.period })
      .eq("id", id)
      .select()
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("You can't edit this entry");

    await logActivity({
      actor,
      module: "reward_entries",
      recordId: id,
      action: "update",
      previousValue: before,
      newValue: data,
      teamLeaderId: before.user_id ?? undefined,
    });

    // A Senior Manager editing their own claim doesn't need telling.
    if (before.user_id && before.user_id !== actor.id && before.points !== data.points) {
      await createNotification({
        recipientUserId: before.user_id,
        title: "Your points were updated",
        body: `${before.points >= 0 ? "+" : ""}${before.points} → ${data.points >= 0 ? "+" : ""}${data.points} points — ${data.note ?? ""}`,
        linkUrl: "/rewards/console",
      });
    }

    revalidatePath("/rewards/console");
    revalidatePath("/rewards/leaderboard");
    revalidatePath("/rewards/recognitions");
    return { error: null };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed to update entry" };
  }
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
    .eq("batch_id", batchId)
    // A submission can be partly approved (approveRewardEntries), so act on
    // whatever is still pending rather than treating it as all-or-nothing.
    .eq("status", "pending");
  if (beforeError) throw new Error(beforeError.message);
  if (!before || before.length === 0) throw new Error("This submission has already been reviewed");

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from("reward_entries")
    .update({ status: "approved", reviewed_by: actor.id, reviewed_at: nowIso })
    .eq("batch_id", batchId)
    .eq("status", "pending")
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

// Moves an approved award back to pending (an org manager approved it by
// mistake, or wants to look again). It then reappears on the approvals page
// to be re-approved or rejected. Only entries that went through approval can
// be unapproved — a Senior Manager's award to a Junior Manager, or their own
// claim — a direct org-manager award to a Senior Manager is edited or
// deleted instead.
export async function unapproveRewardEntry(id: string): Promise<{ error: string | null }> {
  try {
    const actor = await requireRole(...ORG_MANAGER_ROLES);
    const supabase = await createClient();

    const { data: before, error: beforeError } = await supabase
      .from("reward_entries")
      .select("*")
      .eq("id", id)
      .single();
    if (beforeError) throw new Error(beforeError.message);
    const isSelfClaim = !!before.user_id && before.user_id === before.awarded_by;
    if (!before.team_member_id && !isSelfClaim) {
      throw new Error("Only entries that went through approval can be unapproved");
    }
    if (before.status !== "approved") throw new Error("This entry isn't approved");

    const { data, error } = await supabase
      .from("reward_entries")
      .update({ status: "pending", reviewed_by: null, reviewed_at: null })
      .eq("id", id)
      .eq("status", "approved")
      .select()
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("Couldn't unapprove this entry — refresh and try again");

    await logActivity({
      actor,
      module: "reward_entries",
      recordId: id,
      action: "update",
      previousValue: before,
      newValue: data,
    });

    await notifyAwarder(
      supabase,
      before.awarded_by,
      "Points award moved back to pending",
      `${before.points >= 0 ? "+" : ""}${before.points} points${before.note ? ` — ${before.note}` : ""} is awaiting approval again.`,
    );

    revalidatePath("/rewards/console");
    revalidatePath("/rewards/console/approvals");
    revalidatePath("/rewards/leaderboard");
    revalidatePath("/rewards/recognitions");
    return { error: null };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed to unapprove" };
  }
}

// Approves just the chosen entries of a submission (the picker on the approvals
// page). The ones not chosen stay pending — still approvable later, or
// rejectable with a reason. Each Team Leader gets one combined notification.
//
// `quantities` approves less than was asked for on an entry: "OC applied × 2"
// with a quantity of 1 is approved as × 1, with its points scaled down to
// match. The part not approved is dropped (the change is in the activity log
// and the Team Leader is told), not left pending.
export async function approveRewardEntries(
  entryIds: string[],
  quantities: Record<string, number> = {},
): Promise<{ error: string | null; approved: number }> {
  try {
    const actor = await requireRole(...ORG_MANAGER_ROLES);
    const ids = [...new Set(entryIds)];
    if (ids.length === 0) throw new Error("Select at least one to approve");

    const supabase = await createClient();
    const { data: before, error: beforeError } = await supabase
      .from("reward_entries")
      .select("*")
      .in("id", ids)
      .eq("status", "pending");
    if (beforeError) throw new Error(beforeError.message);
    if (!before || before.length !== ids.length) {
      throw new Error("Something was already reviewed or not found — refresh and try again");
    }

    // Entries being approved for less than their full quantity.
    const reduced = new Map<string, { multiplier: number; points: number }>();
    for (const entry of before) {
      const quantity = quantities[entry.id];
      if (quantity === undefined || quantity === entry.multiplier) continue;
      if (typeof quantity !== "number" || !Number.isFinite(quantity) || quantity <= 0 || quantity > entry.multiplier) {
        throw new Error(`Approve between 0 and ${entry.multiplier} of "${entry.task_label ?? entry.note ?? "this entry"}"`);
      }
      const multiplier = Math.round(quantity * 100) / 100;
      const points = Math.round((entry.points * multiplier) / entry.multiplier);
      if (points === 0) throw new Error("That quantity would be worth 0 points");
      reduced.set(entry.id, { multiplier, points });
    }

    const nowIso = new Date().toISOString();
    const review = { status: "approved" as const, reviewed_by: actor.id, reviewed_at: nowIso };
    const wholeIds = ids.filter((id) => !reduced.has(id));
    const data: typeof before = [];
    if (wholeIds.length > 0) {
      const { data: whole, error } = await supabase
        .from("reward_entries")
        .update(review)
        .in("id", wholeIds)
        .eq("status", "pending")
        .select();
      if (error) throw new Error(error.message);
      data.push(...whole);
    }
    for (const [id, change] of reduced) {
      const { data: part, error } = await supabase
        .from("reward_entries")
        .update({ ...review, ...change })
        .eq("id", id)
        .eq("status", "pending")
        .select();
      if (error) throw new Error(error.message);
      data.push(...part);
    }

    for (const entry of data) {
      const was = before.find((e) => e.id === entry.id);
      await logActivity({
        actor,
        module: "reward_entries",
        recordId: entry.id,
        action: "update",
        previousValue: was,
        newValue: entry,
        reason: reduced.has(entry.id) && was ? `Approved ${entry.multiplier} of ${was.multiplier}` : undefined,
      });
    }

    // Each Team Leader hears the approved total, and what was cut down.
    const byAwarder = new Map<string, { total: number; cuts: string[] }>();
    for (const entry of data) {
      const was = before.find((e) => e.id === entry.id);
      const summary = byAwarder.get(entry.awarded_by) ?? { total: 0, cuts: [] };
      summary.total += entry.points;
      if (was && reduced.has(entry.id)) {
        summary.cuts.push(`${entry.task_label ?? entry.note ?? "An entry"}: ${entry.multiplier} of ${was.multiplier} approved`);
      }
      byAwarder.set(entry.awarded_by, summary);
    }
    for (const [awardedBy, { total, cuts }] of byAwarder) {
      await notifyAwarder(
        supabase,
        awardedBy,
        "Points award approved",
        `${total >= 0 ? "+" : ""}${total} points was approved.${cuts.length ? ` ${cuts.join("; ")}.` : ""}`,
      );
    }

    revalidatePath("/rewards/console");
    revalidatePath("/rewards/console/approvals");
    return { error: null, approved: data.length };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed to approve", approved: 0 };
  }
}

// Approves several pending submissions at once (e.g. everything one Team
// Leader sent in). All-or-nothing on validity: if any batch is missing or
// already reviewed, nothing is approved. Each Team Leader gets ONE combined
// notification, not one per Junior Manager.
export async function approveRewardBatches(batchIds: string[]): Promise<{ error: string | null; approved: number }> {
  try {
    const actor = await requireRole(...ORG_MANAGER_ROLES);
    const ids = [...new Set(batchIds)];
    if (ids.length === 0) return { error: null, approved: 0 };

    const supabase = await createClient();
    const { data: before, error: beforeError } = await supabase
      .from("reward_entries")
      .select("*")
      .in("batch_id", ids)
      .eq("status", "pending");
    if (beforeError) throw new Error(beforeError.message);
    if (!before || new Set(before.map((e) => e.batch_id)).size !== ids.length) {
      throw new Error("A submission was already reviewed or not found — refresh and try again");
    }

    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from("reward_entries")
      .update({ status: "approved", reviewed_by: actor.id, reviewed_at: nowIso })
      .in("batch_id", ids)
      .eq("status", "pending")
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

    const totalByAwarder = new Map<string, number>();
    for (const e of before) totalByAwarder.set(e.awarded_by, (totalByAwarder.get(e.awarded_by) ?? 0) + e.points);
    for (const [awardedBy, total] of totalByAwarder) {
      await notifyAwarder(
        supabase,
        awardedBy,
        "Points award approved",
        `${total >= 0 ? "+" : ""}${total} points was approved.`,
      );
    }

    revalidatePath("/rewards/console");
    revalidatePath("/rewards/console/approvals");
    return { error: null, approved: ids.length };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed to approve", approved: 0 };
  }
}

export async function rejectRewardBatch(batchId: string, values: unknown) {
  const actor = await requireRole(...ORG_MANAGER_ROLES);
  const parsed = parseOrThrow(rejectRewardEntryFormSchema, values);

  const supabase = await createClient();
  const { data: before, error: beforeError } = await supabase
    .from("reward_entries")
    .select("*")
    .eq("batch_id", batchId)
    .eq("status", "pending");
  if (beforeError) throw new Error(beforeError.message);
  if (!before || before.length === 0) throw new Error("This submission has already been reviewed");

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
    .eq("status", "pending")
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

// Gives a rejected entry another chance: approves it outright, or moves it
// back to pending so it shows on the approvals page again (where it can be
// approved in part). The rejection reason is cleared either way; the
// activity log keeps it.
export async function reviveRejectedRewardEntry(id: string, to: "approved" | "pending"): Promise<{ error: string | null }> {
  try {
    const actor = await requireRole(...ORG_MANAGER_ROLES);
    if (to !== "approved" && to !== "pending") throw new Error("Choose approve or pending");
    const supabase = await createClient();

    const { data: before, error: beforeError } = await supabase
      .from("reward_entries")
      .select("*")
      .eq("id", id)
      .single();
    if (beforeError) throw new Error(beforeError.message);
    if (before.status !== "rejected") throw new Error("This entry isn't rejected any more — refresh and try again");

    const approving = to === "approved";
    const { data, error } = await supabase
      .from("reward_entries")
      .update({
        status: to,
        reviewed_by: approving ? actor.id : null,
        reviewed_at: approving ? new Date().toISOString() : null,
        rejection_reason: null,
      })
      .eq("id", id)
      .eq("status", "rejected")
      .select()
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("Couldn't update this entry — refresh and try again");

    await logActivity({
      actor,
      module: "reward_entries",
      recordId: id,
      action: "update",
      previousValue: before,
      newValue: data,
    });

    const what = `${before.points >= 0 ? "+" : ""}${before.points} points${before.note ? ` — ${before.note}` : ""}`;
    await notifyAwarder(
      supabase,
      before.awarded_by,
      approving ? "Rejected points award approved" : "Rejected points award moved back to pending",
      approving ? `${what} was rejected earlier and has now been approved.` : `${what} was rejected earlier and is awaiting approval again.`,
    );

    revalidatePath("/rewards/console");
    revalidatePath("/rewards/console/approvals");
    revalidatePath("/rewards/leaderboard");
    revalidatePath("/rewards/recognitions");
    return { error: null };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed to update this entry" };
  }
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

// Shows/hides the real standings on the public Leaderboard and Recognitions
// pages. Administrator, LCP, PM Manager and the VP of People Management only
// (the same set the rewards_settings RLS policy allows).
export async function setStandingsPublic(isPublic: boolean) {
  const actor = await requireOrgManager();
  const supabase = await createClient();

  const { data: before } = await supabase.from("rewards_settings").select("*").eq("id", true).single();
  const { data, error } = await supabase
    .from("rewards_settings")
    .update({ standings_public: isPublic, updated_at: new Date().toISOString(), updated_by: actor.id })
    .eq("id", true)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "rewards_settings",
    recordId: "standings",
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/rewards/console");
  revalidatePath("/rewards/leaderboard");
  revalidatePath("/rewards/recognitions");
  return data;
}
