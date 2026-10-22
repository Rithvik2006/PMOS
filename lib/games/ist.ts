// Game days and weeks run on India time (IST, UTC+5:30, no DST) whatever
// timezone the server is in: a new AIESECdle and a new weekly board start
// at midnight IST.

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// Today's date in IST, as YYYY-MM-DD.
export function istToday(now = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

// The Monday (IST) of the current week, as YYYY-MM-DD, and as the instant
// it started.
export function istWeekStart(now = new Date()): { date: string; iso: string } {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const day = ist.getUTCDay(); // 0 = Sunday
  ist.setUTCDate(ist.getUTCDate() - (day === 0 ? 6 : day - 1));
  const date = ist.toISOString().slice(0, 10);
  return { date, iso: `${date}T00:00:00+05:30` };
}
