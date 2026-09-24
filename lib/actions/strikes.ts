"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { createNotification } from "@/lib/notifications";
import { strikeFormSchema } from "@/lib/validation/strikes";
import { parseOrThrow } from "@/lib/validation/parse";

const STRIKE_ISSUER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"] as const;

export async function createStrike(values: unknown) {
  const actor = await requireRole(...STRIKE_ISSUER_ROLES);
  const parsed = parseOrThrow(strikeFormSchema, values);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("strikes")
    .insert({
      team_member_id: parsed.subject_type === "jm" ? parsed.team_member_id : null,
      user_id: parsed.subject_type === "sm" ? parsed.user_id : null,
      reason: parsed.reason,
      issued_by: actor.id,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "strikes",
    recordId: data.id,
    action: "create",
    newValue: data,
    teamLeaderId: parsed.subject_type === "sm" ? parsed.user_id : undefined,
    reason: parsed.reason,
  });

  if (parsed.subject_type === "sm" && parsed.user_id) {
    await createNotification({
      recipientUserId: parsed.user_id,
      title: "A strike was issued",
      body: parsed.reason,
      linkUrl: "/strikes",
    });
  }

  revalidatePath("/strikes");
  return data;
}

export async function removeStrike(id: string) {
  const actor = await requireRole(...STRIKE_ISSUER_ROLES);

  const supabase = await createClient();
  const { data: before } = await supabase.from("strikes").select("*").eq("id", id).single();
  if (!before) throw new Error("Strike not found");

  const { error } = await supabase.from("strikes").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "strikes",
    recordId: id,
    action: "delete",
    previousValue: before,
    teamLeaderId: before.user_id ?? undefined,
  });

  revalidatePath("/strikes");
}
