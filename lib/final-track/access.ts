import type { CurrentUser } from "@/lib/auth/session";

export function canManageFinalTrack(user: Pick<CurrentUser, "role" | "is_active"> | null) {
  return !!user?.is_active && ["administrator", "lcp", "pm_manager", "vice_president"].includes(user.role);
}
