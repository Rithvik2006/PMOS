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
