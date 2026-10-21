// held_on is a plain date ("YYYY-MM-DD"), so format it without a timezone
// shift (new Date("2026-10-21") is UTC midnight).
export function formatGbmDate(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
