import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database.types";

// Deliberately NOT `import "server-only"` and not built on lib/supabase/admin.ts:
// this is called from proxy.ts (which runs on every request) as well as from
// server code, and it only ever uses the service-role env var on the server.
// Never import it from a Client Component.

// Pages that can never be archived — archiving them would lock people out of
// the basics (or the very page used to un-archive).
export const UNARCHIVABLE_HREFS = ["/dashboard", "/profile", "/help", "/organization/pages", "/organization/new-term"];

function adminClient() {
  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

// proxy.ts checks this on every navigation, so keep the DB read cheap: a short
// in-memory cache per server instance. An archive/un-archive therefore reaches
// every instance within CACHE_TTL_MS (the instance that made the change is
// cleared immediately).
const CACHE_TTL_MS = 10_000;
let cache: { at: number; hrefs: string[] } | null = null;

export function clearArchivedHrefsCache() {
  cache = null;
}

export async function getArchivedHrefs(): Promise<string[]> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.hrefs;
  try {
    const { data, error } = await adminClient().from("archived_pages").select("href");
    if (error) throw error;
    cache = { at: Date.now(), hrefs: (data ?? []).map((r) => r.href) };
    return cache.hrefs;
  } catch {
    // Fail open: a hiccup reading this table shouldn't take the whole app
    // down — keep serving the last known list (or none).
    return cache?.hrefs ?? [];
  }
}

// An archived href covers its sub-routes too (archiving /strikes also covers
// /strikes/anything) but not look-alike prefixes (/performance vs
// /performance-parameters).
export function isArchivedPath(pathname: string, archivedHrefs: string[]): boolean {
  return archivedHrefs.some((href) => pathname === href || pathname.startsWith(href + "/"));
}

// Same set as isOrgManager() in lib/auth/guards.ts (Administrator, LCP, PM
// Manager, and a VP who covers People Management), but by user id and with no
// "server-only" import so proxy.ts can use it. Only called when a request
// actually hits an archived path.
export async function isOrgManagerUserId(userId: string): Promise<boolean> {
  const admin = adminClient();
  const { data: user } = await admin
    .from("users")
    .select("role, department:departments!users_department_id_fkey(department_type)")
    .eq("id", userId)
    .maybeSingle();
  if (!user) return false;
  if (user.role === "administrator" || user.role === "lcp" || user.role === "pm_manager") return true;
  if (user.role !== "vice_president") return false;
  if (user.department?.department_type === "people_management") return true;
  const { data: extra } = await admin
    .from("user_departments")
    .select("department:departments(department_type)")
    .eq("user_id", userId);
  return (extra ?? []).some((r) => r.department?.department_type === "people_management");
}
