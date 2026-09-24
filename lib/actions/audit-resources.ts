"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { auditResourceFormSchema } from "@/lib/validation/audit";
import { parseOrThrow } from "@/lib/validation/parse";

// Same role set as lib/actions/audit.ts's CYCLE_MANAGER_ROLES — resources
// are part of configuring a cycle, managed by the same people.
const RESOURCE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"] as const;

export async function addAuditResource(values: unknown) {
  const actor = await requireRole(...RESOURCE_MANAGER_ROLES);
  const parsed = parseOrThrow(auditResourceFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("audit_cycle_resources")
    .insert({
      audit_cycle_id: parsed.audit_cycle_id,
      title: parsed.title,
      url: parsed.url || null,
      file_path: parsed.file_path || null,
      description: parsed.description || null,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "audit_cycle_resources", recordId: data.id, action: "create", newValue: data });

  revalidatePath(`/audits/${parsed.audit_cycle_id}`);
  return data;
}

export async function updateAuditResource(id: string, values: unknown) {
  const actor = await requireRole(...RESOURCE_MANAGER_ROLES);
  const parsed = parseOrThrow(auditResourceFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase.from("audit_cycle_resources").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("audit_cycle_resources")
    .update({
      title: parsed.title,
      url: parsed.url || null,
      file_path: parsed.file_path || null,
      description: parsed.description || null,
    })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "audit_cycle_resources",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath(`/audits/${parsed.audit_cycle_id}`);
  return data;
}

export async function removeAuditResource(id: string, cycleId: string) {
  const actor = await requireRole(...RESOURCE_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("audit_cycle_resources").select("*").eq("id", id).single();
  const { error } = await supabase.from("audit_cycle_resources").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "audit_cycle_resources",
    recordId: id,
    action: "delete",
    previousValue: before,
  });

  revalidatePath(`/audits/${cycleId}`);
}
