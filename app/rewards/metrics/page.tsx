import { getPublicRnrMetrics } from "@/lib/rnr-metrics-public-data";
import { RnrMetricsView } from "./rnr-metrics-view";

export default async function RnrMetricsPage() {
  const tabs = await getPublicRnrMetrics();

  return (
    <div className="space-y-6">
      <div>
        <p className="label-caps text-primary">Points Framework</p>
        <h1 className="text-3xl font-semibold tracking-tight">RnR Metrics</h1>
        <p className="text-muted-foreground mt-1">Scoring parameters and point bands for each portfolio.</p>
      </div>
      <RnrMetricsView tabs={tabs} />
    </div>
  );
}
