"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { auditDeadlineExtensionFormSchema } from "@/lib/validation/audit";
import { parseOrThrow } from "@/lib/validation/parse";

// Same role set as lib/actions/audit.ts's CYCLE_MANAGER_ROLES — deadline
// extensions are part of configuring a cycle, managed by the same people.
const CYCLE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"] as const;

// Upserts by the (audit_cycle_id, team_leader_id) unique constraint —
// granting a person extra time again just moves their existing extension.
export async function setDeadlineExtension(values: unknown) {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);
  const parsed = parseOrThrow(auditDeadlineExtensionFormSchema, values);

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("audit_deadline_extensions")
    .select("*")
    .eq("audit_cycle_id", parsed.audit_cycle_id)
    .eq("team_leader_id", parsed.team_leader_id)
    .maybeSingle();

  const { data, error } = await supabase
    .from("audit_deadline_extensions")
    .upsert(
      {
        audit_cycle_id: parsed.audit_cycle_id,
        team_leader_id: parsed.team_leader_id,
        extended_deadline: parsed.extended_deadline,
        reason: parsed.reason || null,
      },
      { onConflict: "audit_cycle_id,team_leader_id" },
    )
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "audit_deadline_extensions",
    recordId: data.id,
    action: before ? "update" : "create",
    previousValue: before,
    newValue: data,
    teamLeaderId: parsed.team_leader_id,
  });

  revalidatePath(`/audits/${parsed.audit_cycle_id}`);
  return data;
}

export async function removeDeadlineExtension(id: string, cycleId: string) {
  const actor = await requireRole(...CYCLE_MANAGER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("audit_deadline_extensions").select("*").eq("id", id).single();
  const { error } = await supabase.from("audit_deadline_extensions").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "audit_deadline_extensions",
    recordId: id,
    action: "delete",
    previousValue: before,
    teamLeaderId: before?.team_leader_id,
  });

  revalidatePath(`/audits/${cycleId}`);
}
