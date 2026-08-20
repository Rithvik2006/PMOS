import type { CurrentUser } from "@/lib/auth/session";

export type NavItem = {
  label: string;
  href: string;
};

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

const ORG_MANAGER_NAV: NavItem[] = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Departments", href: "/organization/departments" },
  { label: "Users", href: "/organization/users" },
  { label: "Hierarchy", href: "/organization/hierarchy" },
  { label: "Team Tracker", href: "/team-tracker" },
  { label: "Audits", href: "/audits" },
  { label: "SM Profiles", href: "/organization/senior-managers" },
  { label: "Tasks to SM", href: "/tasks-to-sm" },
  { label: "MB Identity", href: "/mb-identity" },
  { label: "Strikes", href: "/strikes" },
  { label: "Calendar", href: "/calendar" },
  ...PHASE2_ORG_WIDE,
  { label: "Performance Parameters", href: "/performance-parameters" },
  { label: "Analytics", href: "/analytics" },
  { label: "Activity Log", href: "/activity-log" },
  { label: "Help", href: "/help" },
  { label: "Profile", href: "/profile" },
];

export function getNavItems(user: Pick<CurrentUser, "role" | "department">): NavItem[] {
  // The VP of the People Management department gets the same nav as a PM
  // Manager — they have the same org-wide reach (see isOrgManager()).
  if (user.role === "vice_president" && user.department?.department_type === "people_management") {
    return ORG_MANAGER_NAV;
  }

  const role = user.role;
  switch (role) {
    case "administrator":
      return [
        { label: "Dashboard", href: "/dashboard" },
        { label: "Departments", href: "/organization/departments" },
        { label: "Users", href: "/organization/users" },
        { label: "Hierarchy", href: "/organization/hierarchy" },
        { label: "Team Tracker", href: "/team-tracker" },
        { label: "Audits", href: "/audits" },
        { label: "SM Profiles", href: "/organization/senior-managers" },
        { label: "Tasks to SM", href: "/tasks-to-sm" },
        { label: "MB Identity", href: "/mb-identity" },
        { label: "Strikes", href: "/strikes" },
        { label: "Calendar", href: "/calendar" },
        ...PHASE2_ORG_WIDE,
        { label: "Performance Parameters", href: "/performance-parameters" },
        { label: "Analytics", href: "/analytics" },
        { label: "Activity Log", href: "/activity-log" },
        { label: "Help", href: "/help" },
        { label: "Profile", href: "/profile" },
      ];
    case "lcp":
      return [
        { label: "Dashboard", href: "/dashboard" },
        { label: "Departments", href: "/organization/departments" },
        { label: "Users", href: "/organization/users" },
        { label: "Hierarchy", href: "/organization/hierarchy" },
        { label: "Team Tracker", href: "/team-tracker" },
        { label: "Audits", href: "/audits" },
        { label: "SM Profiles", href: "/organization/senior-managers" },
        { label: "Tasks to SM", href: "/tasks-to-sm" },
        { label: "MB Identity", href: "/mb-identity" },
        { label: "Strikes", href: "/strikes" },
        { label: "Calendar", href: "/calendar" },
        ...PHASE2_ORG_WIDE,
        { label: "Analytics", href: "/analytics" },
        { label: "Activity Log", href: "/activity-log" },
        { label: "Help", href: "/help" },
        { label: "Profile", href: "/profile" },
      ];
    case "pm_manager":
      // PM Managers are also treated as Senior-Manager-tier recipients
      // under People Management, so they get "My Tasks" too — unlike the
      // People Management VP, who only assigns tasks via ORG_MANAGER_NAV.
      return [
        ...ORG_MANAGER_NAV.slice(0, 1),
        { label: "My Tasks", href: "/my-tasks" },
        ...ORG_MANAGER_NAV.slice(1),
      ];
    case "vice_president":
      return [
        { label: "Dashboard", href: "/dashboard" },
        { label: "My Department", href: "/vp" },
        { label: "Team Tracker", href: "/team-tracker" },
        { label: "Audits", href: "/audits" },
        { label: "SM Profiles", href: "/organization/senior-managers" },
        { label: "Tasks to SM", href: "/tasks-to-sm" },
        { label: "MB Identity", href: "/mb-identity" },
        { label: "Strikes", href: "/strikes" },
        { label: "Calendar", href: "/calendar" },
        ...PHASE2_ORG_WIDE,
        { label: "Analytics", href: "/analytics" },
        { label: "Activity Log", href: "/activity-log" },
        { label: "Help", href: "/help" },
        { label: "Profile", href: "/profile" },
      ];
    case "senior_manager":
      return [
        { label: "Dashboard", href: "/dashboard" },
        { label: "My Team", href: "/sm/team" },
        { label: "My Tasks", href: "/my-tasks" },
        { label: "Team Building", href: "/team-building" },
        { label: "Team PDP", href: "/team-pdp" },
        { label: "Performance", href: "/performance" },
        { label: "Engagement", href: "/engagement" },
        { label: "Audits", href: "/audits" },
        { label: "SM Directory", href: "/directory" },
        { label: "MB Identity", href: "/mb-identity" },
        { label: "Calendar", href: "/calendar" },
        { label: "Personal PDP", href: "/pdp" },
        { label: "Membership Status", href: "/membership-status" },
        { label: "Leadership", href: "/leadership" },
        { label: "LEC Phases", href: "/lec-phases" },
        { label: "LEC Implementation", href: "/lec" },
        { label: "iXP", href: "/ixp" },
        { label: "Good Case Practices", href: "/gcp" },
        { label: "Attendance", href: "/attendance" },
        { label: "Activity Log", href: "/activity-log" },
        { label: "Help", href: "/help" },
        { label: "Profile", href: "/profile" },
      ];
    case "junior_manager":
      return [
        { label: "Dashboard", href: "/dashboard" },
        { label: "Team Identity", href: "/team-building" },
        { label: "Calendar", href: "/calendar" },
        { label: "Help", href: "/help" },
        { label: "Profile", href: "/profile" },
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
