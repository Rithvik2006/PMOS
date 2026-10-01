"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guards";
import { changeOwnPasswordSchema } from "@/lib/validation/user";
import { parseOrThrow } from "@/lib/validation/parse";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// For the forced first-login password page's "Back to home": a signed-in
// user can't reach the landing page (proxy.ts sends "/" to /dashboard, whose
// layout sends a must-change-password user straight back to /set-password),
// so leaving means signing out first.
export async function signOutToHome() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

// Self-service password change — used both for the forced first-login flow
// and (later, if needed) a regular "change my password" action. Updates
// the caller's own Supabase Auth credentials, then clears the
// must_change_password flag so the /set-password gate in
// lib/supabase/middleware.ts lets them through on the next request.
export async function changeOwnPassword(values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(changeOwnPasswordSchema, values);

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.password });
  if (error) throw new Error(error.message);

  // No RLS policy lets a user UPDATE their own users row (the existing
  // users_update policy only covers org-managers acting on someone else),
  // so this narrow, actor-scoped write goes through the service-role
  // client — requireUser() above already establishes who "actor" is.
  const admin = createAdminClient();
  const { error: updateError } = await admin
    .from("users")
    .update({ must_change_password: false })
    .eq("id", actor.id);
  if (updateError) throw new Error(updateError.message);

  return { success: true };
}
