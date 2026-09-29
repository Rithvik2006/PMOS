export type UnifiedRecord = {
  eventName: string;
  eventDate: string;
  status: string;
  remarks?: string | null;
  agendaImageUrl?: string | null;
  momUrl?: string | null;
  screenshotUrls?: string[] | null;
};

export function computePercentage(records: UnifiedRecord[]) {
  if (records.length === 0) return null;
  const counted = records.filter((r) => r.status === "present" || r.status === "late").length;
  return Math.round((counted / records.length) * 100);
}

export function pctBadgeVariant(pct: number): "success" | "warning" | "destructive" {
  if (pct >= 90) return "success";
  if (pct >= 75) return "warning";
  return "destructive";
}
