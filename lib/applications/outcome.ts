// What happened after someone applied for an internal role. Stored per
// response in application_submission_outcomes; no row = still pending.
// Safe to import from client components.

export const APPLICATION_OUTCOMES = ["selected", "waitlisted", "not_selected", "withdrew"] as const;
export type ApplicationOutcome = (typeof APPLICATION_OUTCOMES)[number];

export const APPLICATION_OUTCOME_LABELS: Record<ApplicationOutcome | "pending", string> = {
  selected: "Selected",
  waitlisted: "Waitlisted",
  not_selected: "Not selected",
  withdrew: "Withdrew",
  pending: "Pending",
};

export const APPLICATION_OUTCOME_COLORS: Record<ApplicationOutcome | "pending", string> = {
  selected: "#0F9D58",
  waitlisted: "#F4B400",
  not_selected: "#DB4437",
  withdrew: "#9E9E9E",
  pending: "#BDBDBD",
};

export function isApplicationOutcome(value: unknown): value is ApplicationOutcome {
  return typeof value === "string" && (APPLICATION_OUTCOMES as readonly string[]).includes(value);
}

// When one person answered more than once, their best outcome counts.
const RANK: Record<ApplicationOutcome | "pending", number> = {
  selected: 4,
  waitlisted: 3,
  not_selected: 2,
  withdrew: 1,
  pending: 0,
};

export type SelectionStats = {
  applicants: number; // distinct people
  selected: number;
  waitlisted: number;
  notSelected: number;
  withdrew: number;
  pending: number;
  // Whether any outcome has been marked yet.
  marked: boolean;
  // selected ÷ applicants, as a whole percent. Null when there are no
  // applicants or (unless requireMarked is false) nothing is marked yet,
  // so an unmarked form reads "—" rather than a misleading 0%.
  selectionRatio: number | null;
};

// Rolls responses up to people: `person` identifies who answered (several
// attempts by one person are one applicant), `outcome` is that response's
// outcome or null while pending.
export function selectionStats(
  rows: { person: string; outcome: string | null | undefined }[],
  { requireMarked = true }: { requireMarked?: boolean } = {},
): SelectionStats {
  const best = new Map<string, ApplicationOutcome | "pending">();
  for (const r of rows) {
    const o = isApplicationOutcome(r.outcome) ? r.outcome : "pending";
    const prev = best.get(r.person);
    if (!prev || RANK[o] > RANK[prev]) best.set(r.person, o);
  }
  const count = (o: ApplicationOutcome | "pending") => [...best.values()].filter((v) => v === o).length;
  const applicants = best.size;
  const selected = count("selected");
  const pending = count("pending");
  const marked = pending < applicants;
  return {
    applicants,
    selected,
    waitlisted: count("waitlisted"),
    notSelected: count("not_selected"),
    withdrew: count("withdrew"),
    pending,
    marked,
    selectionRatio: applicants > 0 && (marked || !requireMarked) ? Math.round((selected / applicants) * 100) : null,
  };
}

// For org-/department-wide ratios: only forms where someone has started
// marking outcomes count, so forms still under review don't drag it to 0%.
export function onlyMarkedForms<T extends { applicationId: string; outcome: string | null | undefined }>(rows: T[]): T[] {
  const marked = new Set(rows.filter((r) => isApplicationOutcome(r.outcome)).map((r) => r.applicationId));
  return rows.filter((r) => marked.has(r.applicationId));
}

// One applicant across attempts. Someone who filled the form through its
// shared link (no login) is told apart by the email they gave.
export const personKey = (s: { user_id: string | null; team_member_id: string | null; respondent_email?: string | null }) =>
  s.team_member_id ? `tm:${s.team_member_id}` : s.user_id ? `u:${s.user_id}` : `e:${s.respondent_email ?? ""}`;
