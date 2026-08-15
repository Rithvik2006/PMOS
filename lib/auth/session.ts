import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/types/database.types";

export type CurrentUser = Tables<"users"> & {
  department: Tables<"departments"> | null;
};

// Cached per-request: safe to call from multiple Server Components/layouts
// without issuing repeat queries.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) return null;

  // departments has three FKs touching users (department FK itself, plus
  // created_by/updated_by audit columns pointing the other way), so the
  // embed target must be named explicitly or PostgREST rejects the query
  // as ambiguous (PGRST201) on every call.
  const { data, error } = await supabase
    .from("users")
    .select("*, department:departments!users_department_id_fkey(*)")
    .eq("id", authUser.id)
    .single();

  if (error || !data) return null;

  return data as CurrentUser;
});

// /dashboard itself branches by role, so every role lands there — this map
// exists for anything that needs a role's "home" link without duplicating
// that branching logic.
export const DASHBOARD_ROOT_BY_ROLE: Record<CurrentUser["role"], string> = {
  administrator: "/dashboard",
  lcp: "/dashboard",
  vice_president: "/dashboard",
  pm_manager: "/dashboard",
  senior_manager: "/dashboard",
  junior_manager: "/dashboard",
};
