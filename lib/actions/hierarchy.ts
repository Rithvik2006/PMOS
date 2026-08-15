"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";

// Reassigns a Senior Manager to a new VP / department. Closes the current
// hierarchy row (effective_to = today) and inserts a new one, rather than
// updating in place — hierarchy changes must stay auditable, and RLS scope
// (via app.current_department_id / app.current_team_leader_id) reads live
// from public.users.department_id, so this also updates that column so the
// new scope takes effect immediately.
export async function reassignHierarchy(input: {
  userId: string;
  reportsToId: string | null;
  departmentId: string;
}) {
  const actor = await requireRole("administrator", "lcp", "pm_manager");

  const supabase = await createClient();

  const { data: current } = await supabase
    .from("hierarchy")
    .select("*")
    .eq("user_id", input.userId)
    .is("effective_to", null)
    .maybeSingle();

  if (current) {
    const { error: closeError } = await supabase
      .from("hierarchy")
      .update({ effective_to: new Date().toISOString().slice(0, 10) })
      .eq("id", current.id);
    if (closeError) throw new Error(closeError.message);
  }

  const { data: newRow, error: insertError } = await supabase
    .from("hierarchy")
    .insert({
      user_id: input.userId,
      reports_to_id: input.reportsToId,
      department_id: input.departmentId,
    })
    .select()
    .single();

  if (insertError) throw new Error(insertError.message);

  const { error: userUpdateError } = await supabase
    .from("users")
    .update({ department_id: input.departmentId })
    .eq("id", input.userId);

  if (userUpdateError) throw new Error(userUpdateError.message);

  await logActivity({
    actor,
    module: "hierarchy",
    recordId: newRow.id,
    action: "assign",
    previousValue: current ?? null,
    newValue: newRow,
    teamLeaderId: input.userId,
  });

  revalidatePath("/organization/hierarchy");
  revalidatePath("/organization/users");
  return newRow;
}
