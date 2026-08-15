"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/guards";

export async function markNotificationRead(id: string) {
  const actor = await requireUser();

  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("recipient_user_id", actor.id);
  if (error) throw new Error(error.message);

  revalidatePath("/", "layout");
}

export async function markAllNotificationsRead() {
  const actor = await requireUser();

  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq("recipient_user_id", actor.id)
    .eq("is_read", false);
  if (error) throw new Error(error.message);

  revalidatePath("/", "layout");
}
