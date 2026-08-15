import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

type CreateNotificationInput = {
  recipientUserId: string;
  title: string;
  body?: string | null;
  linkUrl?: string | null;
};

// Writes an in-app notification using the service-role client — there is
// no insert RLS policy on notifications, so writes only ever happen from
// trusted server-side code right after the triggering event succeeds.
export async function createNotification(input: CreateNotificationInput) {
  const admin = createAdminClient();
  const { error } = await admin.from("notifications").insert({
    recipient_user_id: input.recipientUserId,
    title: input.title,
    body: input.body ?? null,
    link_url: input.linkUrl ?? null,
    channel: "in_app",
  });

  if (error) {
    console.error("[notifications] failed to create notification", error, input);
  }
}
