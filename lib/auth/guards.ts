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

export const isOrgManager = (role: CurrentUser["role"]) =>
  role === "administrator" || role === "lcp" || role === "pm_manager";
