"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOrgManager } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";

// Org-wide switch: may Senior Managers download their own team's report?
export async function setSmTeamReportEnabled(enabled: boolean) {
  const actor = await requireOrgManager();
  if (typeof enabled !== "boolean") throw new Error("Invalid value");
  const supabase = await createClient();
  const { data: before } = await supabase.from("report_settings").select("*").eq("id", 1).single();
  const { data, error } = await supabase
    .from("report_settings")
    .update({ sm_team_report_enabled: enabled, updated_by: actor.id, updated_at: new Date().toISOString() })
    .eq("id", 1)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "report_settings", action: "update", previousValue: before, newValue: data });
  revalidatePath("/department-reports");
  revalidatePath("/sm/team");
  return data;
}
