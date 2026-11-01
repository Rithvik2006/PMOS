import "server-only";
import { isOrgManager } from "@/lib/auth/guards";
import { getNavItems, type NavSection } from "@/lib/nav-config";
import type { CurrentUser } from "@/lib/auth/session";
import { getArchivedHrefs, isArchivedPath } from "@/lib/archived-pages";

type NavUser = Pick<CurrentUser, "role" | "departments">;

// The sidebar (and Help page) for this user with archived pages applied:
// hidden entirely for everyone except org managers, who still see them —
// gathered into their own "Archived" group at the end of the sidebar (and
// flagged `archived`).
export async function getVisibleNavItems(user: NavUser): Promise<NavSection[]> {
  const sections = getNavItems(user);
  const archived = await getArchivedHrefs();
  if (archived.length === 0) return sections;

  if (isOrgManager(user)) {
    const archivedItems = sections.flatMap((sec) =>
      sec.items.filter((item) => isArchivedPath(item.href, archived)).map((item) => ({ ...item, archived: true })),
    );
    const live = sections
      .map((sec) => ({ ...sec, items: sec.items.filter((item) => !isArchivedPath(item.href, archived)) }))
      .filter((sec) => sec.items.length > 0);
    return archivedItems.length > 0 ? [...live, { title: "Archived", items: archivedItems }] : live;
  }
  return sections
    .map((sec) => ({ ...sec, items: sec.items.filter((item) => !isArchivedPath(item.href, archived)) }))
    .filter((sec) => sec.items.length > 0);
}

// Every distinct sidebar page across all roles, for the archive management
// page. Built from the same getNavItems() output the sidebar uses, so a new
// nav entry shows up here automatically.
export function getAllNavPages(): { label: string; href: string; section: string }[] {
  const roles: CurrentUser["role"][] = [
    "administrator",
    "lcp",
    "pm_manager",
    "vice_president",
    "senior_manager",
    "junior_manager",
  ];
  const seen = new Map<string, { label: string; href: string; section: string }>();
  for (const role of roles) {
    for (const sec of getNavItems({ role, departments: [] })) {
      for (const item of sec.items) {
        if (!seen.has(item.href)) seen.set(item.href, { label: item.label, href: item.href, section: sec.title });
      }
    }
  }
  return [...seen.values()];
}
