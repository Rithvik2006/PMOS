"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import {
  personalDetailsFormSchema,
  type PersonalDetailsFormValues,
} from "@/lib/validation/personal-details";
import type { TablesUpdate } from "@/lib/types/database.types";
import { parseOrThrow } from "@/lib/validation/parse";

function emptyToNull(obj: PersonalDetailsFormValues): TablesUpdate<"personal_details"> {
  return Object.fromEntries(
    Object.entries(obj).map(([k, v]) => [k, v === "" ? null : v]),
  ) as TablesUpdate<"personal_details">;
}

// Every role fills their own personal details (self-service profile).
// RLS's personal_details_select/insert/update/delete policies already
// scope this to `user_id = current_user_id()`, this action just adds a
// clean upsert + activity-log wrapper.
export async function upsertOwnPersonalDetails(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(personalDetailsFormSchema, values);
  const patch = emptyToNull(parsed);

  const supabase = await createClient();

  const { data: existing } = await supabase
    .from("personal_details")
    .select("*")
    .eq("user_id", actor.id)
    .maybeSingle();

  // Manual insert-vs-update rather than .upsert(onConflict) — the unique
  // constraint on user_id is a partial index (excludes team_member-owned
  // rows), which PostgREST's generated ON CONFLICT clause can't target.
  const { data, error } = existing
    ? await supabase
        .from("personal_details")
        .update(patch)
        .eq("id", existing.id)
        .select()
        .single()
    : await supabase
        .from("personal_details")
        .insert({ user_id: actor.id, ...patch })
        .select()
        .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "personal_details",
    recordId: data.id,
    action: existing ? "update" : "create",
    previousValue: existing ?? null,
    newValue: data,
  });

  revalidatePath("/profile");
  return data;
}
