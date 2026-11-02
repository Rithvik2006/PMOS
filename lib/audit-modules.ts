// Shared client+server constants for the audit checklist. The actual
// live-data completion check (which needs server-only DB access) lives in
// lib/audit-completion.ts.

// An audit_exemptions row with both module_key and question_id null means
// "relaxed from this entire audit cycle" — no submission, no pass/fail, not
// counted anywhere — rather than just one module or question being waived.
export function isCycleExemption(e: { module_key: string | null; question_id: string | null }): boolean {
  return e.module_key === null && e.question_id === null;
}

export function hasCycleExemption(exemptions: { module_key: string | null; question_id: string | null }[]): boolean {
  return exemptions.some(isCycleExemption);
}

type ModuleExemption = { module_key: string | null; engagement_type?: string | null };

// Modules relaxed as a whole. A row with engagement_type set only relaxes
// that one compulsory engagement type, not the Engagement module.
export function exemptModuleKeysOf(exemptions: ModuleExemption[]): Set<string> {
  return new Set(exemptions.filter((e) => e.module_key && !e.engagement_type).map((e) => e.module_key as string));
}

// Compulsory engagement types this Team Leader still has to log, once any
// relaxed for them are taken out.
export function requiredEngagementTypesFor(required: string[], exemptions: ModuleExemption[]): string[] {
  const relaxed = new Set(exemptions.map((e) => e.engagement_type).filter((t): t is string => !!t));
  return required.filter((t) => !relaxed.has(t));
}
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
  "rnr",
  "pdp_tribes",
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
  rnr: "RnR (Rewards & Recognition)",
  pdp_tribes: "PDP Tribes",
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
  rnr: "/rewards/console",
  // Junior Managers pick their own slot, so a Team Leader has nothing to fill
  // in here — the checklist shows which of their GB still need to instead.
  pdp_tribes: "/pdp-tribes/console",
};

export const AUDIT_MODULES_WITHOUT_FILL_IN_LINK: readonly AuditModuleKey[] = ["pdp_tribes"];
