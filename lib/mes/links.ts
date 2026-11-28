import { formatIST } from "@/lib/date";

export function mesReportPath(id: string, scope = "all", named = false) {
  const query = new URLSearchParams();
  if (scope !== "all") query.set("scope", scope);
  if (named) query.set("names", "1");
  return `/mes-extractor/${encodeURIComponent(id)}/report${query.size ? `?${query}` : ""}`;
}

export function mesImportDate(id: string) {
  return formatIST(new Date(Number(id.slice(0, 13))).toISOString());
}
