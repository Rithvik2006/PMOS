"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser, requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import {
  performanceParameterFormSchema,
  bulkPerformanceParameterFormSchema,
  performanceRecordFormSchema,
  weeklyTaskFormSchema,
  weekCommentFormSchema,
} from "@/lib/validation/performance";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database.types";
import { parseOrThrow } from "@/lib/validation/parse";

type SB = SupabaseClient<Database>;

async function teamLeaderOfMember(supabase: SB, teamMemberId: string) {
  const { data } = await supabase
    .from("team_members")
    .select("teams!inner(team_leader_id)")
    .eq("id", teamMemberId)
    .single();
  return data ? (data.teams as unknown as { team_leader_id: string }).team_leader_id : undefined;
}

// Administrator/PM Manager/LCP/any Vice President can configure a
// department-wide default parameter.
export async function createDepartmentPerformanceParameter(departmentId: string, values: unknown) {
  const actor = await requireRole("administrator", "pm_manager", "lcp", "vice_president");
  const parsed = parseOrThrow(performanceParameterFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("performance_parameters")
    .insert({ department_id: departmentId, team_id: null, parameter_name: parsed.parameter_name })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "performance_parameters",
    recordId: data.id,
    action: "create",
    newValue: data,
  });

  revalidatePath("/performance");
  revalidatePath("/performance-parameters");
  return data;
}

// Senior Manager adds a custom parameter scoped to their own team.
export async function createTeamPerformanceParameter(values: unknown) {
  const actor = await requireUser();
  if (actor.role !== "senior_manager") {
    throw new Error("Only a Senior Manager can add a custom parameter for their own team");
  }
  if (!actor.department_id) throw new Error("Your account has no department assigned");
  const parsed = parseOrThrow(performanceParameterFormSchema, values);

  const supabase = await createClient();
  const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", actor.id).single();
  if (!team) throw new Error("No team found");

  const { data, error } = await supabase
    .from("performance_parameters")
    .insert({
      department_id: actor.department_id,
      team_id: team.id,
      parameter_name: parsed.parameter_name,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "performance_parameters",
    recordId: data.id,
    action: "create",
    newValue: data,
  });

  revalidatePath("/performance");
  return data;
}

// Org manager applies one or more parameter names to one or more
// departments at once (a cartesian product of names x departments), instead
// of repeating the single-department/single-name dialog per combination.
export async function bulkCreateDepartmentPerformanceParameters(values: unknown) {
  const actor = await requireRole("administrator", "pm_manager", "lcp", "vice_president");
  const parsed = parseOrThrow(bulkPerformanceParameterFormSchema, values);

  const rows = parsed.department_ids.flatMap((departmentId) =>
    parsed.parameter_names.map((parameterName) => ({
      department_id: departmentId,
      team_id: null,
      parameter_name: parameterName,
    })),
  );

  const supabase = await createClient();
  const { data, error } = await supabase.from("performance_parameters").insert(rows).select();
  if (error) throw new Error(error.message);

  await Promise.all(
    data.map((row) =>
      logActivity({
        actor,
        module: "performance_parameters",
        recordId: row.id,
        action: "create",
        newValue: row,
      }),
    ),
  );

  revalidatePath("/performance");
  revalidatePath("/performance-parameters");
  return data;
}

// Real, permanent removal (not the is_active toggle below). This cascades
// to performance_records for every team member scored against this
// parameter — the caller must confirm that loss before calling this.
export async function deleteDepartmentPerformanceParameter(id: string) {
  const actor = await requireRole("administrator", "pm_manager", "lcp", "vice_president");

  const supabase = await createClient();
  const { data: before } = await supabase.from("performance_parameters").select("*").eq("id", id).single();
  if (!before) throw new Error("Parameter not found");

  const { error } = await supabase.from("performance_parameters").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "performance_parameters",
    recordId: id,
    action: "delete",
    previousValue: before,
  });

  revalidatePath("/performance");
  revalidatePath("/performance-parameters");
}

// Senior Manager removes their own custom parameter (team_id === their
// team — never a department default, which stays org-managed). "month"
// only clears this month's target/achieved records so the parameter keeps
// working in other months; "all" deletes the parameter itself, cascading
// to every recorded value for it in every month. Uses the service-role
// client for the actual mutation (matching deleteTeamMember's pattern)
// so this doesn't depend on a specific RLS policy existing for the
// delete — ownership is verified in code first either way.
export async function removeTeamPerformanceParameter(
  parameterId: string,
  scope: "month" | "all",
  weekStartDates?: string[],
) {
  const actor = await requireUser();
  if (actor.role !== "senior_manager") {
    throw new Error("Only a Senior Manager can remove their own team's custom parameter");
  }

  const supabase = await createClient();
  const { data: param } = await supabase.from("performance_parameters").select("*").eq("id", parameterId).single();
  if (!param) throw new Error("Parameter not found");

  const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", actor.id).single();
  if (!team || param.team_id !== team.id) {
    throw new Error("You can only remove a custom parameter you added for your own team");
  }

  const admin = createAdminClient();

  if (scope === "all") {
    const { error } = await admin.from("performance_parameters").delete().eq("id", parameterId);
    if (error) throw new Error(error.message);

    await logActivity({
      actor,
      module: "performance_parameters",
      recordId: parameterId,
      action: "delete",
      previousValue: param,
    });
  } else {
    if (!weekStartDates || weekStartDates.length === 0) throw new Error("No weeks given to clear");

    const { data: members } = await supabase.from("team_members").select("id").eq("team_id", team.id);
    const memberIds = (members ?? []).map((m) => m.id);

    const { error } = await admin
      .from("performance_records")
      .delete()
      .eq("parameter_id", parameterId)
      .in("team_member_id", memberIds.length > 0 ? memberIds : ["00000000-0000-0000-0000-000000000000"])
      .in("week_start_date", weekStartDates);
    if (error) throw new Error(error.message);

    await logActivity({
      actor,
      module: "performance_records",
      recordId: parameterId,
      action: "delete",
      reason: `Cleared "${param.parameter_name}" for ${weekStartDates.join(", ")}`,
    });
  }

  revalidatePath("/performance");
}

export async function setPerformanceParameterActive(id: string, isActive: boolean) {
  const actor = await requireUser();

  const supabase = await createClient();
  const { data: before } = await supabase.from("performance_parameters").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("performance_parameters")
    .update({ is_active: isActive })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "performance_parameters",
    recordId: id,
    action: isActive ? "restore" : "archive",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/performance");
  revalidatePath("/performance-parameters");
  return data;
}

// Senior Manager sets a parameter's target/achieved for one Junior Manager
// for one calendar week — target at the start of the week, achieved updated
// as the JM completes it (or at week's end). An Administrator/PM
// Manager/LCP/Vice President can override on the Team Leader's behalf (RLS
// enforces scoping), with a reason required when overwriting an existing
// record.
export async function upsertPerformanceRecord(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(performanceRecordFormSchema, values);

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("performance_records")
    .select("*")
    .eq("team_member_id", parsed.team_member_id)
    .eq("parameter_id", parsed.parameter_id)
    .eq("week_start_date", parsed.week_start_date)
    .maybeSingle();

  const isOverride =
    actor.role !== "senior_manager" && !!existing && (existing.target !== null || existing.achieved !== null);
  if (isOverride && !parsed.override_reason) {
    throw new Error("A reason is required when overriding a Team Leader's performance record");
  }

  const patch = { target: parsed.target, achieved: parsed.achieved };

  const { data, error } = existing
    ? await supabase.from("performance_records").update(patch).eq("id", existing.id).select().single()
    : await supabase
        .from("performance_records")
        .insert({
          team_member_id: parsed.team_member_id,
          parameter_id: parsed.parameter_id,
          week_start_date: parsed.week_start_date,
          ...patch,
        })
        .select()
        .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "performance_records",
    recordId: data.id,
    action: existing ? "update" : "create",
    previousValue: existing ?? null,
    newValue: data,
    teamLeaderId: await teamLeaderOfMember(supabase, parsed.team_member_id),
    reason: isOverride ? parsed.override_reason : null,
  });

  revalidatePath("/performance");
  return data;
}

export async function addWeeklyTask(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(weeklyTaskFormSchema, values);

  const supabase = await createClient();
  const { count } = await supabase
    .from("weekly_tasks")
    .select("id", { count: "exact", head: true })
    .eq("team_member_id", parsed.team_member_id)
    .eq("week_start_date", parsed.week_start_date);

  const { data, error } = await supabase
    .from("weekly_tasks")
    .insert({
      team_member_id: parsed.team_member_id,
      week_start_date: parsed.week_start_date,
      task_text: parsed.task_text,
      task_order: count ?? 0,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "weekly_tasks",
    recordId: data.id,
    action: "create",
    newValue: data,
    teamLeaderId: await teamLeaderOfMember(supabase, parsed.team_member_id),
  });

  revalidatePath("/performance");
  return data;
}

export async function toggleWeeklyTask(id: string, isCompleted: boolean) {
  const actor = await requireUser();

  const supabase = await createClient();
  const { data: before } = await supabase.from("weekly_tasks").select("*").eq("id", id).single();
  if (!before) throw new Error("Weekly task not found");

  const { data, error } = await supabase
    .from("weekly_tasks")
    .update({ is_completed: isCompleted })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "weekly_tasks",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
    teamLeaderId: await teamLeaderOfMember(supabase, before.team_member_id),
  });

  revalidatePath("/performance");
  return data;
}

export async function removeWeeklyTask(id: string) {
  const actor = await requireUser();

  const supabase = await createClient();
  const { data: before } = await supabase.from("weekly_tasks").select("*").eq("id", id).single();
  if (!before) throw new Error("Weekly task not found");

  const { error } = await supabase.from("weekly_tasks").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "weekly_tasks",
    recordId: id,
    action: "delete",
    previousValue: before,
    teamLeaderId: await teamLeaderOfMember(supabase, before.team_member_id),
  });

  revalidatePath("/performance");
}

// Saves (or, when empty, clears) the comment for one Junior Manager's week.
// Returned as { error } rather than thrown, since production hides a thrown
// message behind a generic error.
export async function saveWeekComment(values: unknown): Promise<{ error: string | null }> {
  try {
    const actor = await requireUser();
    const parsed = parseOrThrow(weekCommentFormSchema, values);
    const supabase = await createClient();

    const { data: before } = await supabase
      .from("performance_week_comments")
      .select("*")
      .eq("team_member_id", parsed.team_member_id)
      .eq("week_start_date", parsed.week_start_date)
      .maybeSingle();

    let after = null;
    if (parsed.comment === "") {
      if (!before) return { error: null };
      // .select() so an RLS-filtered delete (0 rows) isn't mistaken for success.
      const { data: deleted, error } = await supabase
        .from("performance_week_comments")
        .delete()
        .eq("id", before.id)
        .select("id");
      if (error) throw new Error(error.message);
      if (!deleted || deleted.length === 0) throw new Error("You can't change this comment");
    } else {
      const { data, error } = await supabase
        .from("performance_week_comments")
        .upsert(
          {
            team_member_id: parsed.team_member_id,
            week_start_date: parsed.week_start_date,
            comment: parsed.comment,
            visible_to_member: parsed.visible_to_member,
          },
          { onConflict: "team_member_id,week_start_date" },
        )
        .select()
        .single();
      if (error) throw new Error(error.message);
      after = data;
    }

    await logActivity({
      actor,
      module: "performance_week_comments",
      recordId: (after ?? before)!.id,
      action: !before ? "create" : after ? "update" : "delete",
      previousValue: before,
      newValue: after,
      teamLeaderId: await teamLeaderOfMember(supabase, parsed.team_member_id),
    });

    revalidatePath("/performance");
    revalidatePath("/team-tracker");
    return { error: null };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed to save comment" };
  }
}
