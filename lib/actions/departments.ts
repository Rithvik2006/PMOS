"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { departmentFormSchema } from "@/lib/validation/department";

export async function createDepartment(values: unknown) {
  const actor = await requireRole("administrator", "lcp", "pm_manager");
  const parsed = departmentFormSchema.parse(values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("departments")
    .insert({ name: parsed.name, is_people_management: parsed.is_people_management })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "departments",
    recordId: data.id,
    action: "create",
    newValue: data,
  });

  revalidatePath("/organization/departments");
  return data;
}

export async function renameDepartment(id: string, name: string) {
  const actor = await requireRole("administrator", "lcp", "pm_manager");
  const parsed = departmentFormSchema.pick({ name: true }).parse({ name });

  const supabase = await createClient();
  const { data: before } = await supabase.from("departments").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("departments")
    .update({ name: parsed.name })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "departments",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/organization/departments");
  return data;
}

// Hard-deletes a department. Only succeeds if nothing references it
// (teams, users, activity logs, etc. all use RESTRICT foreign keys) — for
// any department that's actually been used, archive it instead.
export async function deleteDepartment(id: string) {
  const actor = await requireRole("administrator", "lcp", "pm_manager");

  const supabase = await createClient();
  const { data: before } = await supabase.from("departments").select("*").eq("id", id).single();
  if (!before) throw new Error("Department not found");

  const { error } = await supabase.from("departments").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") {
      throw new Error("This department is still in use (teams, users, or records reference it) — archive it instead.");
    }
    throw new Error(error.message);
  }

  await logActivity({
    actor,
    module: "departments",
    recordId: id,
    action: "delete",
    previousValue: before,
  });

  revalidatePath("/organization/departments");
}

export async function setDepartmentActive(id: string, isActive: boolean) {
  const actor = await requireRole("administrator", "lcp", "pm_manager");

  const supabase = await createClient();
  const { data: before } = await supabase.from("departments").select("*").eq("id", id).single();

  const { data, error } = await supabase
    .from("departments")
    .update({ is_active: isActive })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "departments",
    recordId: id,
    action: isActive ? "restore" : "archive",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/organization/departments");
  return data;
}
