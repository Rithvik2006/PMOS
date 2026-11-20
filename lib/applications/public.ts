import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Tables } from "@/lib/types/database.types";

// Internal Roles forms opened through a shared link (/apply/<token>), by
// people without a TEA login. Everything here reads with the service role,
// so it only ever returns a form whose link is switched on.

const TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/;

export type PublicApplicationState = "open" | "not_published" | "not_yet_open" | "closed";

export type PublicApplication = {
  application: Tables<"applications">;
  state: PublicApplicationState;
};

export async function loadPublicApplication(token: string): Promise<PublicApplication | null> {
  if (!TOKEN_RE.test(token)) return null;
  const { data: application } = await createAdminClient()
    .from("applications")
    .select("*")
    .eq("public_token", token)
    .eq("public_link_enabled", true)
    .maybeSingle();
  if (!application) return null;
  const now = Date.now();
  const state: PublicApplicationState = !application.is_published
    ? "not_published"
    : now < new Date(application.start_at).getTime()
      ? "not_yet_open"
      : now > new Date(application.end_at).getTime()
        ? "closed"
        : "open";
  return { application, state };
}

// Where a guest's uploads go, inside the application's private files.
export const publicUploadPrefix = (applicationId: string) => `${applicationId}/public/`;
