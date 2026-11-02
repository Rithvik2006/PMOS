// IST (Asia/Kolkata) has a fixed +05:30 offset with no DST, which is what
// makes these helpers this simple without a timezone library. Used
// throughout the audits module so every timestamp is shown/entered in IST
// regardless of the viewer's browser timezone.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// Display: always renders in IST regardless of the viewer's browser timezone.
export function formatIST(iso: string | null, opts?: Intl.DateTimeFormatOptions): string {
  if (!iso) return "—";
  return (
    new Date(iso).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
      ...opts,
    }) + " IST"
  );
}

// datetime-local input value -> ISO instant, interpreting the typed
// wall-clock time as IST (not the browser's local zone). datetime-local
// values have no offset ("2026-09-01T10:00"); appending +05:30 makes it an
// unambiguous IST instant that `Date` parses correctly.
export function istInputToISOString(localValue: string): string {
  return new Date(`${localValue}:00+05:30`).toISOString();
}

// ISO instant -> datetime-local input value, expressed in IST wall-clock
// time (for prefilling/defaulting inputs) regardless of browser timezone.
export function isoToISTInputValue(iso: string): string {
  return new Date(new Date(iso).getTime() + IST_OFFSET_MS).toISOString().slice(0, 16);
}

// Whether an event on `date` (YYYY-MM-DD) at `time` (HH:MM[:SS], IST) has
// started. One with no time counts as started once its day is over.
export function eventHasStarted(date: string, time: string | null, now = new Date()): boolean {
  const ist = new Date(now.getTime() + IST_OFFSET_MS).toISOString();
  const today = ist.slice(0, 10);
  if (date !== today) return date < today;
  return !!time && time <= ist.slice(11, 19);
}

// "2 hours ago" style relative time for activity feeds — falls back to a
// plain IST date once it's more than a few weeks old, since "6 weeks ago"
// stops being a useful unit at that point.
export function formatRelativeTime(iso: string): string {
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? "" : "s"} ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} hour${diffHour === 1 ? "" : "s"} ago`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} day${diffDay === 1 ? "" : "s"} ago`;
  const diffWeek = Math.floor(diffDay / 7);
  if (diffWeek < 5) return `${diffWeek} week${diffWeek === 1 ? "" : "s"} ago`;
  return formatIST(iso, { dateStyle: "medium", timeStyle: undefined }).replace(" IST", "");
}
