import type { CurrentUser } from "@/lib/auth/session";

export type NavItem = {
  label: string;
  href: string;
  // Set (by getVisibleNavItems) only for org managers, who still see archived
  // pages; everyone else never receives an archived item at all.
  archived?: boolean;
  // Reachable from the page search (Ctrl+K), the avatar menu or another page,
  // but not listed in the sidebar itself — keeps the sidebar short while the
  // Help and Page Visibility pages still know about the page.
  hiddenInSidebar?: boolean;
};

export type NavSection = {
  title: string;
  items: NavItem[];
};

function section(title: string, items: NavItem[]): NavSection {
  return { title, items };
}

const DASHBOARD_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Calendar", href: "/calendar" },
];

const OVERVIEW_SECTION = section("Overview", DASHBOARD_ITEMS);

const MEMBER_DEVELOPMENT_SECTION = section("Member Development", [
  { label: "Personal PDP", href: "/pdp" },
  { label: "Membership Status", href: "/membership-status" },
  { label: "Leadership", href: "/leadership" },
  { label: "LEC Phases", href: "/lec-phases" },
  { label: "LEC Implementation", href: "/lec" },
  { label: "iXP", href: "/ixp" },
  { label: "Good Case Practices", href: "/gcp" },
  { label: "Attendance", href: "/attendance" },
]);

const FUN_SECTION = section("Fun", [
  { label: "AIESEC Runner", href: "/game" },
  { label: "AIESECdle", href: "/game/aiesecdle" },
  { label: "Deep Cuts", href: "/game/deep-cuts" },
  { label: "Mafia", href: "/game/mafia" },
]);

// Help and Profile live in the avatar menu (top right) and the page search.
const ACCOUNT_SECTION = section("Account", [
  { label: "Help", href: "/help", hiddenInSidebar: true },
  { label: "Profile", href: "/profile", hiddenInSidebar: true },
]);

// Org managers' Overview also holds the organization setup pages.
const ORG_OVERVIEW_SECTION = section("Overview", [
  ...DASHBOARD_ITEMS,
  { label: "Departments", href: "/organization/departments" },
  { label: "Users", href: "/organization/users" },
  { label: "Hierarchy", href: "/organization/hierarchy" },
  { label: "Page Visibility", href: "/organization/pages" },
]);

// Admin, LCP, PM Managers and the VP of People Management — the same
// org-wide reach (see isOrgManager()). PM Managers also get "My Tasks",
// since they're Senior-Manager-tier recipients under People Management;
// the People Management VP only assigns tasks. LCPs don't see Membership
// Growth.
function orgManagerSections(opts: { includeMyTasks: boolean; includeMembershipGrowth: boolean; includeNewTerm?: boolean }): NavSection[] {
  return [
    // Only Administrators can download everything and clear it for a new term.
    opts.includeNewTerm
      ? section(ORG_OVERVIEW_SECTION.title, [...ORG_OVERVIEW_SECTION.items, { label: "New Term", href: "/organization/new-term" }])
      : ORG_OVERVIEW_SECTION,
    section("People", [
      { label: "Team Tracker", href: "/team-tracker" },
      { label: "SM Profiles", href: "/organization/senior-managers" },
      { label: "JM Profiles", href: "/organization/junior-managers" },
      { label: "MB Identity", href: "/mb-identity" },
      { label: "Strikes", href: "/strikes" },
      { label: "Rewards", href: "/rewards/console" },
      { label: "The Final Track", href: "/final-track/manage" },
    ]),
    section("Operations", [
      { label: "Audits", href: "/audits" },
      { label: "Internal Roles", href: "/applications" },
      { label: "GB Meetings", href: "/gb-meetings" },
      { label: "PDP Tribes", href: "/pdp-tribes/console" },
      { label: "Newsletters", href: "/newsletters/console" },
      { label: "Performance Parameters", href: "/performance-parameters" },
      { label: "Tasks to SM", href: "/tasks-to-sm" },
      ...(opts.includeMyTasks ? [{ label: "My Tasks", href: "/my-tasks" }] : []),
    ]),
    MEMBER_DEVELOPMENT_SECTION,
    section("Reports", [
      { label: "Weekly Reports", href: "/weekly-reports" },
      { label: "Department Reports", href: "/department-reports" },
      { label: "MES Extractor", href: "/mes-extractor" },
      { label: "MB Pipeline Analyser", href: "/mb-pipeline" },
      { label: "Analytics", href: "/analytics" },
      ...(opts.includeMembershipGrowth ? [{ label: "Membership Growth", href: "/membership-growth" }] : []),
      { label: "Activity Log", href: "/activity-log" },
    ]),
    FUN_SECTION,
    ACCOUNT_SECTION,
  ];
}

export function getNavItems(user: Pick<CurrentUser, "role" | "departments">): NavSection[] {
  if (user.role === "vice_president" && user.departments.some((d) => d.department_type === "people_management")) {
    return orgManagerSections({ includeMyTasks: false, includeMembershipGrowth: true });
  }

  const role = user.role;
  switch (role) {
    case "administrator":
      return orgManagerSections({ includeMyTasks: false, includeMembershipGrowth: true, includeNewTerm: true });
    case "lcp":
      return orgManagerSections({ includeMyTasks: false, includeMembershipGrowth: false });
    case "pm_manager":
      return orgManagerSections({ includeMyTasks: true, includeMembershipGrowth: true });
    case "vice_president":
      return [
        section("Overview", [...DASHBOARD_ITEMS, { label: "My Department", href: "/vp" }]),
        section("People", [
          { label: "Team Tracker", href: "/team-tracker" },
          { label: "SM Profiles", href: "/organization/senior-managers" },
          { label: "JM Profiles", href: "/organization/junior-managers" },
          { label: "MB Identity", href: "/mb-identity" },
          { label: "Strikes", href: "/strikes" },
          { label: "Rewards", href: "/rewards/console" },
          { label: "The Final Track", href: "/final-track/manage" },
        ]),
        section("Operations", [
          { label: "Audits", href: "/audits" },
          { label: "Internal Roles", href: "/applications" },
          { label: "PDP Tribes", href: "/pdp-tribes/console" },
          { label: "Newsletters", href: "/newsletters/console" },
          { label: "Submit to Newsletter", href: "/newsletters/submit" },
          { label: "Performance Parameters", href: "/performance-parameters" },
          { label: "Tasks to SM", href: "/tasks-to-sm" },
        ]),
        MEMBER_DEVELOPMENT_SECTION,
        section("Reports", [
          { label: "Weekly Reports", href: "/weekly-reports" },
          { label: "Analytics", href: "/analytics" },
          { label: "Activity Log", href: "/activity-log" },
        ]),
        FUN_SECTION,
        ACCOUNT_SECTION,
      ];
    case "senior_manager":
      return [
        OVERVIEW_SECTION,
        section("My Team", [
          { label: "My Team", href: "/sm/team" },
          { label: "Team Building", href: "/team-building" },
          { label: "Team PDP", href: "/team-pdp" },
          { label: "Performance", href: "/performance" },
          { label: "Engagement", href: "/engagement" },
          { label: "Unofficial Team Points", href: "/team-points" },
        ]),
        section("Operations", [
          { label: "My Tasks", href: "/my-tasks" },
          { label: "Audits", href: "/audits" },
          { label: "Internal Roles", href: "/applications" },
          { label: "PDP Tribes", href: "/pdp-tribes/console" },
          { label: "Submit to Newsletter", href: "/newsletters/submit" },
          { label: "SM Directory", href: "/directory" },
          { label: "MB Identity", href: "/mb-identity" },
        ]),
        MEMBER_DEVELOPMENT_SECTION,
        section("Records", [
          { label: "Rewards", href: "/rewards/console" },
          { label: "Strikes", href: "/strikes" },
          { label: "Activity Log", href: "/activity-log" },
        ]),
        FUN_SECTION,
        ACCOUNT_SECTION,
      ];
    case "junior_manager":
      return [
        OVERVIEW_SECTION,
        section("My Team", [{ label: "Team Identity", href: "/team-building" }]),
        section("Applications", [
          { label: "Internal Roles", href: "/applications" },
          { label: "PDP Tribes", href: "/pdp-tribes" },
          { label: "Submit to Newsletter", href: "/newsletters/submit" },
        ]),
        FUN_SECTION,
        ACCOUNT_SECTION,
      ];
  }
}

export const ROLE_LABEL: Record<CurrentUser["role"], string> = {
  administrator: "Administrator",
  lcp: "Local Committee President",
  vice_president: "Vice President",
  pm_manager: "PM Manager",
  senior_manager: "Senior Manager / Team Leader",
  junior_manager: "Junior Manager",
};
