import type { CurrentUser } from "@/lib/auth/session";

export type NavItem = {
  label: string;
  href: string;
  // Set (by getVisibleNavItems) only for org managers, who still see archived
  // pages; everyone else never receives an archived item at all.
  archived?: boolean;
};

export type NavSection = {
  title: string;
  items: NavItem[];
};

function section(title: string, items: NavItem[]): NavSection {
  return { title, items };
}

const PHASE2_ORG_WIDE: NavItem[] = [
  { label: "Personal PDP", href: "/pdp" },
  { label: "Membership Status", href: "/membership-status" },
  { label: "Leadership", href: "/leadership" },
  { label: "LEC Phases", href: "/lec-phases" },
  { label: "LEC Implementation", href: "/lec" },
  { label: "iXP", href: "/ixp" },
  { label: "Good Case Practices", href: "/gcp" },
  { label: "Attendance", href: "/attendance" },
];

const PERSONAL_DEVELOPMENT_SECTION = section("Personal Development", PHASE2_ORG_WIDE);
const ACCOUNT_SECTION = section("Account", [
  { label: "Help", href: "/help" },
  { label: "Profile", href: "/profile" },
  { label: "AIESEC Runner", href: "/game" },
  { label: "AIESECdle", href: "/game/aiesecdle" },
]);

// Shared by pm_manager and the VP of People Management — they have the
// same org-wide reach (see isOrgManager()). PM Managers additionally get
// "My Tasks" in Team Management, since they're also Senior-Manager-tier
// recipients under People Management — the People Management VP only
// assigns tasks, never receives them.
function orgManagerSections(includeMyTasks: boolean): NavSection[] {
  return [
    section("Overview", [
      { label: "Dashboard", href: "/dashboard" },
      { label: "Calendar", href: "/calendar" },
    ]),
    section("Organization", [
      { label: "Departments", href: "/organization/departments" },
      { label: "Users", href: "/organization/users" },
      { label: "Hierarchy", href: "/organization/hierarchy" },
      { label: "Page Visibility", href: "/organization/pages" },
    ]),
    section("Team Management", [
      { label: "Team Tracker", href: "/team-tracker" },
      { label: "Audits", href: "/audits" },
      { label: "Internal Roles", href: "/applications" },
      { label: "GB Meetings", href: "/gb-meetings" },
      { label: "SM Profiles", href: "/organization/senior-managers" },
      { label: "JM Profiles", href: "/organization/junior-managers" },
      { label: "Tasks to SM", href: "/tasks-to-sm" },
      ...(includeMyTasks ? [{ label: "My Tasks", href: "/my-tasks" }] : []),
      { label: "MB Identity", href: "/mb-identity" },
      { label: "Strikes", href: "/strikes" },
      { label: "Rewards", href: "/rewards/console" },
      { label: "Newsletters", href: "/newsletters/console" },
      { label: "PDP Tribes", href: "/pdp-tribes/console" },
      { label: "Performance Parameters", href: "/performance-parameters" },
    ]),
    PERSONAL_DEVELOPMENT_SECTION,
    section("Insights", [
      { label: "Weekly Reports", href: "/weekly-reports" },
      { label: "Department Reports", href: "/department-reports" },
      { label: "Analytics", href: "/analytics" },
      { label: "Membership Growth", href: "/membership-growth" },
      { label: "Activity Log", href: "/activity-log" },
    ]),
    ACCOUNT_SECTION,
  ];
}

export function getNavItems(user: Pick<CurrentUser, "role" | "departments">): NavSection[] {
  if (user.role === "vice_president" && user.departments.some((d) => d.department_type === "people_management")) {
    return orgManagerSections(false);
  }

  const role = user.role;
  switch (role) {
    case "administrator":
      return orgManagerSections(false);
    case "lcp":
      return [
        section("Overview", [
          { label: "Dashboard", href: "/dashboard" },
          { label: "Calendar", href: "/calendar" },
        ]),
        section("Organization", [
          { label: "Departments", href: "/organization/departments" },
          { label: "Users", href: "/organization/users" },
          { label: "Hierarchy", href: "/organization/hierarchy" },
          { label: "Page Visibility", href: "/organization/pages" },
        ]),
        section("Team Management", [
          { label: "Team Tracker", href: "/team-tracker" },
          { label: "Audits", href: "/audits" },
          { label: "Internal Roles", href: "/applications" },
          { label: "GB Meetings", href: "/gb-meetings" },
          { label: "SM Profiles", href: "/organization/senior-managers" },
          { label: "JM Profiles", href: "/organization/junior-managers" },
          { label: "Tasks to SM", href: "/tasks-to-sm" },
          { label: "MB Identity", href: "/mb-identity" },
          { label: "Strikes", href: "/strikes" },
          { label: "Rewards", href: "/rewards/console" },
          { label: "Newsletters", href: "/newsletters/console" },
          { label: "PDP Tribes", href: "/pdp-tribes/console" },
          { label: "Performance Parameters", href: "/performance-parameters" },
        ]),
        PERSONAL_DEVELOPMENT_SECTION,
        section("Insights", [
          { label: "Weekly Reports", href: "/weekly-reports" },
          { label: "Department Reports", href: "/department-reports" },
      { label: "Analytics", href: "/analytics" },
          { label: "Activity Log", href: "/activity-log" },
        ]),
        ACCOUNT_SECTION,
      ];
    case "pm_manager":
      return orgManagerSections(true);
    case "vice_president":
      return [
        section("Overview", [
          { label: "Dashboard", href: "/dashboard" },
          { label: "Calendar", href: "/calendar" },
        ]),
        section("Organization", [{ label: "My Department", href: "/vp" }]),
        section("Team Management", [
          { label: "Team Tracker", href: "/team-tracker" },
          { label: "Audits", href: "/audits" },
          { label: "Internal Roles", href: "/applications" },
          { label: "SM Profiles", href: "/organization/senior-managers" },
          { label: "JM Profiles", href: "/organization/junior-managers" },
          { label: "Tasks to SM", href: "/tasks-to-sm" },
          { label: "MB Identity", href: "/mb-identity" },
          { label: "Strikes", href: "/strikes" },
          { label: "Rewards", href: "/rewards/console" },
          { label: "Newsletters", href: "/newsletters/console" },
          { label: "Submit to Newsletter", href: "/newsletters/submit" },
          { label: "PDP Tribes", href: "/pdp-tribes/console" },
          { label: "Performance Parameters", href: "/performance-parameters" },
        ]),
        PERSONAL_DEVELOPMENT_SECTION,
        section("Insights", [
          { label: "Weekly Reports", href: "/weekly-reports" },
      { label: "Analytics", href: "/analytics" },
          { label: "Activity Log", href: "/activity-log" },
        ]),
        ACCOUNT_SECTION,
      ];
    case "senior_manager":
      return [
        section("Overview", [
          { label: "Dashboard", href: "/dashboard" },
          { label: "Calendar", href: "/calendar" },
        ]),
        section("My Team", [
          { label: "My Team", href: "/sm/team" },
          { label: "Team Building", href: "/team-building" },
          { label: "Team PDP", href: "/team-pdp" },
          { label: "Performance", href: "/performance" },
          { label: "Engagement", href: "/engagement" },
          { label: "Unofficial Team Points", href: "/team-points" },
        ]),
        section("Tasks & Audits", [
          { label: "My Tasks", href: "/my-tasks" },
          { label: "Audits", href: "/audits" },
          { label: "Internal Roles", href: "/applications" },
          { label: "PDP Tribes", href: "/pdp-tribes/console" },
          { label: "Submit to Newsletter", href: "/newsletters/submit" },
          { label: "SM Directory", href: "/directory" },
          { label: "MB Identity", href: "/mb-identity" },
        ]),
        PERSONAL_DEVELOPMENT_SECTION,
        section("Insights", [
          { label: "Activity Log", href: "/activity-log" },
          { label: "Strikes", href: "/strikes" },
          { label: "Rewards", href: "/rewards/console" },
        ]),
        ACCOUNT_SECTION,
      ];
    case "junior_manager":
      return [
        section("Overview", [
          { label: "Dashboard", href: "/dashboard" },
          { label: "Calendar", href: "/calendar" },
        ]),
        section("My Team", [{ label: "Team Identity", href: "/team-building" }]),
        section("Applications", [
          { label: "Internal Roles", href: "/applications" },
          { label: "PDP Tribes", href: "/pdp-tribes" },
          { label: "Submit to Newsletter", href: "/newsletters/submit" },
        ]),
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
