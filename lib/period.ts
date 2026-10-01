// Shared helpers for the monthly-versioning pattern used by
// membership_status, leadership_tracking, etc. — period is always
// stored as the first-of-month date.

export function currentPeriod(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

// Reads a `?period=` search param: a valid first-of-month date, else the
// current month.
export function parsePeriod(param: string | undefined): string {
  return /^\d{4}-\d{2}-01$/.test(param ?? "") ? param! : currentPeriod();
}

export function formatPeriod(period: string): string {
  const date = new Date(period + "T00:00:00");
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

// Shifts a period by `delta` months (negative for earlier). Used by pages
// that let the viewer page between months instead of being stuck on
// currentPeriod() — e.g. right after a month rolls over, before this
// month's data exists yet, last month's is otherwise unreachable.
export function shiftPeriod(period: string, delta: number): string {
  const date = new Date(period + "T00:00:00");
  date.setMonth(date.getMonth() + delta);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-01`;
}
