// Shared red/yellow/green semantic mapping for pass/fail-style results,
// reused across the Audits pages so "pass" always reads green and "fail"
// always reads red, everywhere it appears.
export function resultBadgeVariant(
  result: string | null | undefined,
): "success" | "destructive" | "warning" {
  if (result === "pass") return "success";
  if (result === "fail") return "destructive";
  return "warning";
}
