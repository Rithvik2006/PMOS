import type { CurrentUser } from "@/lib/auth/session";

export function mesAccess(user: Pick<CurrentUser, "role" | "departments" | "is_active"> | null) {
  const vpPm = user?.role === "vice_president" && user.departments.some((d) => d.department_type === "people_management");
  const namedUpload = Boolean(user?.is_active && (vpPm || user.role === "lcp"));
  const namedReport = namedUpload || Boolean(user?.is_active && user.role === "administrator");
  const upload = namedUpload || Boolean(user?.is_active && user.role === "pm_manager");
  return { upload, namedUpload, namedReport, view: upload || namedReport };
}
