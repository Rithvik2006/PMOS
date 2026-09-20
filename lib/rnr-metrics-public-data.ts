import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type PublicRnrMetricBand = { points: number; label: string };

export type PublicRnrMetricParameter = {
  id: string;
  name: string;
  bands: PublicRnrMetricBand[];
  max_points: number;
  source_note: string | null;
};

export type PublicRnrMetricTab = {
  id: string;
  label: string;
  parameters: PublicRnrMetricParameter[];
};

export async function getPublicRnrMetrics(): Promise<PublicRnrMetricTab[]> {
  const admin = createAdminClient();
  const [{ data: tabs }, { data: parameters }] = await Promise.all([
    admin.from("rnr_metric_tabs").select("id, label, tab_order").order("tab_order"),
    admin
      .from("rnr_metric_parameters")
      .select("id, tab_id, name, bands, max_points, source_note, parameter_order")
      .order("parameter_order"),
  ]);

  const parametersByTab = new Map<string, PublicRnrMetricParameter[]>();
  for (const p of parameters ?? []) {
    const list = parametersByTab.get(p.tab_id) ?? [];
    list.push({
      id: p.id,
      name: p.name,
      bands: (p.bands as PublicRnrMetricBand[] | null) ?? [],
      max_points: p.max_points,
      source_note: p.source_note,
    });
    parametersByTab.set(p.tab_id, list);
  }

  return (tabs ?? []).map((t) => ({
    id: t.id,
    label: t.label,
    parameters: parametersByTab.get(t.id) ?? [],
  }));
}
