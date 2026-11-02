"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { auditExemptionFormSchema } from "@/lib/validation/audit";
import { parseOrThrow } from "@/lib/validation/parse";

// Same role set as lib/actions/audit.ts's CYCLE_MANAGER_ROLES — exemptions
// are part of configuring a cycle, managed by the same people.
const CYCLE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"] as const;

export async function addAuditExemption(values: unknown) {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);
  const parsed = parseOrThrow(auditExemptionFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("audit_exemptions")
    .insert({
      audit_cycle_id: parsed.audit_cycle_id,
      team_leader_id: parsed.team_leader_id,
      module_key: parsed.module_key,
      question_id: parsed.question_id,
      engagement_type: parsed.engagement_type ?? null,
      reason: parsed.reason || null,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "audit_exemptions",
    recordId: data.id,
    action: "create",
    newValue: data,
    teamLeaderId: parsed.team_leader_id,
  });

  revalidatePath(`/audits/${parsed.audit_cycle_id}`);
  return data;
}

export async function removeAuditExemption(id: string, cycleId: string) {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("audit_exemptions").select("*").eq("id", id).single();
  const { error } = await supabase.from("audit_exemptions").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "audit_exemptions",
    recordId: id,
    action: "delete",
    previousValue: before,
    teamLeaderId: before?.team_leader_id,
  });

  revalidatePath(`/audits/${cycleId}`);
}
