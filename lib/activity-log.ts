import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CurrentUser } from "@/lib/auth/session";
import type { Json } from "@/lib/types/database.types";

type LogActivityInput = {
  actor: CurrentUser;
  module: string;
  recordId?: string | null;
  action: "create" | "update" | "delete" | "restore" | "assign" | "archive" | (string & {});
  previousValue?: Json | null;
  newValue?: Json | null;
  // For a senior_manager actor this defaults to the actor themself; pass
  // explicitly when logging an action taken *about* a specific team leader
  // (e.g. a VP editing that team leader's data).
  teamLeaderId?: string | null;
  // Required by callers when an Administrator/PM Manager/LCP overwrites
  // data a Senior Manager already entered (Personal PDP, Membership
  // Status, Leadership, LEC Implementation, iXP) — the accountability
  // trail for why the override happened.
  reason?: string | null;
};

// Writes an append-only activity_logs row using the service-role client so
// the write always succeeds regardless of the actor's own read-scope on
// activity_logs. Call this from every mutating server action, right after
// the mutation succeeds.
export async function logActivity(input: LogActivityInput) {
  const admin = createAdminClient();

  const teamLeaderId =
    input.teamLeaderId ?? (input.actor.role === "senior_manager" ? input.actor.id : null);

  const { error } = await admin.from("activity_logs").insert({
    actor_user_id: input.actor.id,
    actor_role: input.actor.role,
    department_id: input.actor.department_id,
    team_leader_id: teamLeaderId,
    module: input.module,
    record_id: input.recordId ?? null,
    action: input.action,
    previous_value: input.previousValue ?? null,
    new_value: input.newValue ?? null,
    reason: input.reason ?? null,
  });

  if (error) {
    // Activity logging must never silently fail on a real mutation, but it
    // also shouldn't roll back a mutation that already succeeded — surface
    // it loudly server-side instead.
    console.error("[activity-log] failed to write log entry", error, input);
  }
}
