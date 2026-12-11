"use server";

import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { AUDIT_MODULE_KEYS } from "@/lib/audit-modules";
import { getTeamDeadline } from "@/lib/audit-completion";
import { getAuditModulePreview } from "@/lib/audit-module-preview";
import { createClient } from "@/lib/supabase/server";

const request = z.object({ cycleId: z.uuid(), submissionId: z.uuid(), key: z.enum(AUDIT_MODULE_KEYS) });

export async function loadRequiredAuditModule(input: unknown) {
  const actor = await requireRole("administrator", "pm_manager", "vice_president", "lcp");
  if (!actor.is_active) throw new Error("Audit review access is required.");
  const { cycleId, submissionId, key } = request.parse(input);
  const supabase = await createClient();
  const { data: submission, error } = await supabase.from("audit_submissions").select("team_leader_id")
    .eq("id", submissionId).eq("audit_cycle_id", cycleId).maybeSingle();
  if (error || !submission) throw new Error("Audit submission unavailable.");

  const [cycle, requirement] = await Promise.all([
    supabase.from("audit_cycles").select("id, period, submission_deadline").eq("id", cycleId).maybeSingle(),
    supabase.from("audit_requirements").select("module_key").eq("audit_cycle_id", cycleId).eq("module_key", key).maybeSingle(),
  ]);
  if (cycle.error || requirement.error || !cycle.data || !requirement.data) throw new Error("Audit requirement unavailable.");
  const deadline = key === "engagement" ? await getTeamDeadline(supabase, cycle.data, submission.team_leader_id) : undefined;
  return getAuditModulePreview(supabase, key, submission.team_leader_id, cycle.data.period, deadline);
}
