import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/types/database.types";

export type CurrentUser = Tables<"users"> & {
  // Their primary department (users.department_id) — unchanged meaning,
  // still what every "home department" label in the UI shows.
  department: Tables<"departments"> | null;
  // Primary + any extra departments from user_departments (VPs only; every
  // other role just gets their single primary department here too, or none
  // for administrator/lcp). Use this for any query that needs to scope by
  // "all departments this person covers" — RLS does the same union via
  // app.current_department_ids(), so this must stay in sync with that.
  departments: Tables<"departments">[];
  departmentIds: string[];
};

// Cached per-request: safe to call from multiple Server Components/layouts
// without issuing repeat queries.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();

  // Proxy already verifies the session once per request (lib/supabase/middleware.ts)
  // and hands us the result via this header, saving a second auth.getUser()
  // network round trip to Supabase for the same JWT. Falls back to
  // verifying directly for any request path Proxy's matcher doesn't cover.
  const verifiedUserId = (await headers()).get("x-verified-user-id");
  let authUserId: string | null;
  if (verifiedUserId) {
    authUserId = verifiedUserId;
  } else {
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();
    authUserId = authUser?.id ?? null;
  }

  if (!authUserId) return null;

  // departments has three FKs touching users (department FK itself, plus
  // created_by/updated_by audit columns pointing the other way), so the
  // embed target must be named explicitly or PostgREST rejects the query
  // as ambiguous (PGRST201) on every call.
  const [{ data, error }, { data: extraDepartments }] = await Promise.all([
    supabase
      .from("users")
      .select("*, department:departments!users_department_id_fkey(*)")
      .eq("id", authUserId)
      .single(),
    supabase
      .from("user_departments")
      .select("department:departments(*)")
      .eq("user_id", authUserId),
  ]);

  if (error || !data) return null;

  const departments = [
    ...(data.department ? [data.department] : []),
    ...(extraDepartments ?? []).map((row) => row.department).filter((d) => d !== null),
  ];

  return {
    ...data,
    departments,
    departmentIds: departments.map((d) => d.id),
  } as CurrentUser;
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
