"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { avatarFormSchema } from "@/lib/validation/personal-details";
import { parseOrThrow } from "@/lib/validation/parse";

// Uses the service-role client (not the RLS-scoped one) so this can
// touch the `users` table without needing a broad self-update RLS policy
// on it — the only column this ever writes is avatar_url, and only for
// the caller's own row, both guaranteed by this function's code rather
// than by row-level security.
export async function updateOwnAvatar(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(avatarFormSchema, values);

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("users")
    .update({ avatar_url: parsed.avatar_url || null })
    .eq("id", actor.id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "users",
    recordId: actor.id,
    action: "update",
    newValue: { avatar_url: data.avatar_url },
  });

  revalidatePath("/profile");
  revalidatePath("/", "layout");
  return data;
}
