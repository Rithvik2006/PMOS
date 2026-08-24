import "server-only";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/session";

export class UnauthorizedError extends Error {
  constructor(message = "You do not have permission to perform this action.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

// Throws if there is no signed-in user; otherwise returns them.
// Use at the top of every server action before touching the database.
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError("You must be signed in.");
  return user;
}

// Throws unless the current user's role is one of `roles`.
// This is a defense-in-depth check for a clean error message in the UI —
// RLS policies are the actual enforcement layer and will reject the
// underlying query regardless of this check.
export async function requireRole(
  ...roles: CurrentUser["role"][]
): Promise<CurrentUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) {
    throw new UnauthorizedError(
      `This action requires one of the following roles: ${roles.join(", ")}.`,
    );
  }
  return user;
}

// A Vice President who covers the People Management department (whether
// that's their primary department or one of their extra ones — see
// CurrentUser.departments) has the same org-wide reach as an
// Administrator/LCP/PM Manager. Mirrors the app.is_pm_manager() SQL
// function, which every RLS policy already relies on via
// app.current_department_ids() — so it counts them as an org manager
// everywhere this app-layer check is used, not just their primary
// department.
export function isOrgManager(user: Pick<CurrentUser, "role" | "departments">): boolean {
  if (user.role === "administrator" || user.role === "lcp" || user.role === "pm_manager") return true;
  return user.role === "vice_president" && user.departments.some((d) => d.department_type === "people_management");
}

// Same authorization as requireRole("administrator", "lcp", "pm_manager"),
// but also admits the Vice President of the People Management department.
export async function requireOrgManager(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!isOrgManager(user)) {
    throw new UnauthorizedError(
      "This action requires an Administrator, LCP, PM Manager, or the VP of People Management.",
    );
  }
  return user;
}
