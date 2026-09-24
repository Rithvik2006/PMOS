"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { mbIdentityFormSchema } from "@/lib/validation/mb-identity";
import { parseOrThrow } from "@/lib/validation/parse";

const MB_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"] as const;

// MB (Management Body — the group of all Senior Managers in this LC) has
// exactly one identity record, org-wide. Upserts the singleton row.
export async function upsertMbIdentity(values: unknown) {
  const actor = await requireRole(...MB_MANAGER_ROLES);
  const parsed = parseOrThrow(mbIdentityFormSchema, values);

  const supabase = await createClient();
  const { data: existing } = await supabase.from("mb_identity").select("*").maybeSingle();

  const patch = {
    mb_name: parsed.mb_name || null,
    mb_song: parsed.mb_song || null,
    mb_values: parsed.mb_values || null,
    mb_goals: parsed.mb_goals || null,
    vision: parsed.vision || null,
    mission: parsed.mission || null,
    mb_picture_url: parsed.mb_picture_url || null,
  };

  const { data, error } = existing
    ? await supabase.from("mb_identity").update(patch).eq("id", existing.id).select().single()
    : await supabase.from("mb_identity").insert(patch).select().single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "mb_identity",
    recordId: data.id,
    action: existing ? "update" : "create",
    previousValue: existing ?? null,
    newValue: data,
  });

  revalidatePath("/mb-identity");
  return data;
}
