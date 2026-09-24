"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser, requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { gcpFormSchema } from "@/lib/validation/gcp";
import { parseOrThrow } from "@/lib/validation/parse";

export async function createGcpEntry(values: unknown) {
  const actor = await requireUser();
  if (actor.role !== "senior_manager" && actor.role !== "administrator" && actor.role !== "pm_manager") {
    throw new Error("Only Senior Managers can submit Good Case Practices");
  }
  if (!actor.department_id) throw new Error("Your account has no department assigned");

  const parsed = parseOrThrow(gcpFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("gcp_entries")
    .insert({
      submitted_by: actor.id,
      department_id: actor.department_id,
      gcp_date: parsed.gcp_date,
      gcp_name: parsed.gcp_name,
      about: parsed.about || null,
      problem: parsed.problem || null,
      explanation: parsed.explanation || null,
      drive_link: parsed.drive_link || null,
      additional_info: parsed.additional_info || null,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "gcp_entries",
    recordId: data.id,
    action: "create",
    newValue: data,
  });

  revalidatePath("/gcp");
  return data;
}

export async function removeGcpEntry(id: string) {
  const actor = await requireRole("administrator", "pm_manager", "vice_president");

  const supabase = await createClient();
  const { data: before } = await supabase.from("gcp_entries").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("gcp_entries")
    .update({ is_active: false })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "gcp_entries",
    recordId: id,
    action: "archive",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/gcp");
  return data;
}
