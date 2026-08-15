// Weeks are real calendar weeks (Monday-start). A week "belongs" to whichever
// month contains its Monday, so months naturally get 4 or 5 week rows instead
// of a fixed count — matches how the org actually plans week-by-week.

function toDateOnly(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function mondayOf(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay(); // 0 = Sunday
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function currentWeekStart(): string {
  return toDateOnly(mondayOf(new Date()));
}

// period is "YYYY-MM-01". Returns the Monday date (YYYY-MM-DD) of every week
// whose Monday falls within that calendar month.
export function weeksInMonth(period: string): string[] {
  const [year, month] = period.split("-").map(Number);
  const firstOfMonth = new Date(year, month - 1, 1);
  const lastOfMonth = new Date(year, month, 0);

  const weeks: string[] = [];
  let cursor = mondayOf(firstOfMonth);
  if (cursor < firstOfMonth) cursor.setDate(cursor.getDate() + 7);
  while (cursor <= lastOfMonth) {
    weeks.push(toDateOnly(cursor));
    cursor = new Date(cursor);
    cursor.setDate(cursor.getDate() + 7);
  }
  return weeks;
}

export function formatWeekLabel(weekStartDate: string): string {
  const start = new Date(weekStartDate + "T00:00:00");
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const startLabel = start.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const endLabel = end.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `${startLabel} – ${endLabel}`;
}

export function periodOfWeek(weekStartDate: string): string {
  const [year, month] = weekStartDate.split("-").map(Number);
  return `${year}-${String(month).padStart(2, "0")}-01`;
}
