"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import {
  rnrMetricTabFormSchema,
  rnrMetricParameterFormSchema,
  parseBulkRnrMetricParameterLine,
  type BulkRnrMetricParameterResult,
} from "@/lib/validation/rnr-metrics";
import { parseOrThrow } from "@/lib/validation/parse";

const RNR_METRICS_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"] as const;

export async function createRnrMetricTab(values: unknown) {
  const actor = await requireRole(...RNR_METRICS_MANAGER_ROLES);
  const parsed = parseOrThrow(rnrMetricTabFormSchema, values);

  const supabase = await createClient();
  const { count } = await supabase.from("rnr_metric_tabs").select("id", { count: "exact", head: true });

  const { data, error } = await supabase
    .from("rnr_metric_tabs")
    .insert({ label: parsed.label, tab_order: count ?? 0, created_by: actor.id })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "rnr_metric_tabs", recordId: data.id, action: "create", newValue: data });

  revalidatePath("/rewards/console/metrics");
  revalidatePath("/rewards/metrics");
  return data;
}

export async function updateRnrMetricTab(id: string, values: unknown) {
  const actor = await requireRole(...RNR_METRICS_MANAGER_ROLES);
  const parsed = parseOrThrow(rnrMetricTabFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("rnr_metric_tabs").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("rnr_metric_tabs")
    .update({ label: parsed.label, updated_by: actor.id })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "rnr_metric_tabs",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/rewards/console/metrics");
  revalidatePath("/rewards/metrics");
  return data;
}

export async function deleteRnrMetricTab(id: string) {
  const actor = await requireRole(...RNR_METRICS_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("rnr_metric_tabs").select("*").eq("id", id).single();
  if (!before) throw new Error("Tab not found");

  const { error } = await supabase.from("rnr_metric_tabs").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "rnr_metric_tabs", recordId: id, action: "delete", previousValue: before });

  revalidatePath("/rewards/console/metrics");
  revalidatePath("/rewards/metrics");
}

export async function createRnrMetricParameter(values: unknown) {
  const actor = await requireRole(...RNR_METRICS_MANAGER_ROLES);
  const parsed = parseOrThrow(rnrMetricParameterFormSchema, values);

  const supabase = await createClient();
  const { count } = await supabase
    .from("rnr_metric_parameters")
    .select("id", { count: "exact", head: true })
    .eq("tab_id", parsed.tab_id);

  const { data, error } = await supabase
    .from("rnr_metric_parameters")
    .insert({
      tab_id: parsed.tab_id,
      name: parsed.name,
      bands: parsed.bands,
      max_points: parsed.max_points,
      source_note: parsed.source_note || null,
      parameter_order: count ?? 0,
      created_by: actor.id,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "rnr_metric_parameters",
    recordId: data.id,
    action: "create",
    newValue: data,
  });

  revalidatePath("/rewards/console/metrics");
  revalidatePath("/rewards/metrics");
  return data;
}

// One line per parameter (see parseBulkRnrMetricParameterLine for the exact
// format) — each row is validated and inserted independently so a typo on
// row 3 doesn't lose rows 1-2, mirroring bulkCreateUsers's per-row result
// reporting.
export async function bulkCreateRnrMetricParameters(
  tabId: string,
  rawText: string,
): Promise<BulkRnrMetricParameterResult[]> {
  const actor = await requireRole(...RNR_METRICS_MANAGER_ROLES);

  const supabase = await createClient();
  const { count: startCount } = await supabase
    .from("rnr_metric_parameters")
    .select("id", { count: "exact", head: true })
    .eq("tab_id", tabId);

  const lines = rawText
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const results: BulkRnrMetricParameterResult[] = [];
  let nextOrder = startCount ?? 0;

  for (let i = 0; i < lines.length; i++) {
    const rowNumber = i + 1;
    const line = lines[i];
    const rowName = line.split("|")[0]?.trim() ?? "";

    try {
      const parsed = parseBulkRnrMetricParameterLine(line, tabId);

      const { data, error } = await supabase
        .from("rnr_metric_parameters")
        .insert({
          tab_id: parsed.tab_id,
          name: parsed.name,
          bands: parsed.bands,
          max_points: parsed.max_points,
          source_note: parsed.source_note || null,
          parameter_order: nextOrder,
          created_by: actor.id,
        })
        .select()
        .single();

      if (error) throw new Error(error.message);
      nextOrder++;

      await logActivity({
        actor,
        module: "rnr_metric_parameters",
        recordId: data.id,
        action: "create",
        newValue: data,
      });

      results.push({ row: rowNumber, name: parsed.name, status: "success" });
    } catch (err) {
      results.push({
        row: rowNumber,
        name: rowName,
        status: "error",
        error_message: err instanceof Error ? err.message : "Failed to add parameter",
      });
    }
  }

  revalidatePath("/rewards/console/metrics");
  revalidatePath("/rewards/metrics");
  return results;
}

export async function updateRnrMetricParameter(id: string, values: unknown) {
  const actor = await requireRole(...RNR_METRICS_MANAGER_ROLES);
  const parsed = parseOrThrow(rnrMetricParameterFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("rnr_metric_parameters").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("rnr_metric_parameters")
    .update({
      tab_id: parsed.tab_id,
      name: parsed.name,
      bands: parsed.bands,
      max_points: parsed.max_points,
      source_note: parsed.source_note || null,
      updated_by: actor.id,
    })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "rnr_metric_parameters",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/rewards/console/metrics");
  revalidatePath("/rewards/metrics");
  return data;
}

export async function deleteRnrMetricParameter(id: string) {
  const actor = await requireRole(...RNR_METRICS_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("rnr_metric_parameters").select("*").eq("id", id).single();
  if (!before) throw new Error("Parameter not found");

  const { error } = await supabase.from("rnr_metric_parameters").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "rnr_metric_parameters",
    recordId: id,
    action: "delete",
    previousValue: before,
  });

  revalidatePath("/rewards/console/metrics");
  revalidatePath("/rewards/metrics");
}
