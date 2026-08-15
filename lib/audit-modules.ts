// Shared client+server constants for the audit checklist. The actual
// live-data completion check (which needs server-only DB access) lives in
// lib/audit-completion.ts.
export const AUDIT_MODULE_KEYS = [
  "personal_details",
  "personal_pdp",
  "membership_status",
  "leadership",
  "lec_implementation",
  "ixp",
  "attendance",
  "team_building",
  "team_pdp",
  "performance",
  "engagement",
  "gcp",
] as const;

export type AuditModuleKey = (typeof AUDIT_MODULE_KEYS)[number];

export const AUDIT_MODULE_LABELS: Record<AuditModuleKey, string> = {
  personal_details: "Personal Details",
  personal_pdp: "Personal PDP",
  membership_status: "Membership Status",
  leadership: "Leadership",
  lec_implementation: "LEC Implementation",
  ixp: "iXP",
  attendance: "Attendance",
  team_building: "Team Building",
  team_pdp: "Team PDP",
  performance: "Performance",
  engagement: "Engagement",
  gcp: "Good Case Practices",
};

export const AUDIT_MODULE_LINKS: Record<AuditModuleKey, string> = {
  personal_details: "/profile",
  personal_pdp: "/pdp",
  membership_status: "/membership-status",
  leadership: "/leadership",
  lec_implementation: "/lec",
  ixp: "/ixp",
  attendance: "/attendance",
  team_building: "/team-building",
  team_pdp: "/team-pdp",
  performance: "/performance",
  engagement: "/engagement",
  gcp: "/gcp",
};
