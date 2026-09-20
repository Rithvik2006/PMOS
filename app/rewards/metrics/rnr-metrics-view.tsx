"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { PublicRnrMetricTab } from "@/lib/rnr-metrics-public-data";

export function RnrMetricsView({ tabs }: { tabs: PublicRnrMetricTab[] }) {
  const [activeTabId, setActiveTabId] = useState(tabs[0]?.id ?? null);
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0] ?? null;

  if (tabs.length === 0) {
    return <p className="text-muted-foreground text-sm">No metrics published yet.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTabId(t.id)}
            className={cn(
              "rounded-md border px-3 py-1.5 text-sm font-medium transition-colors",
              t.id === activeTab?.id
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background hover:bg-accent",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {!activeTab || activeTab.parameters.length === 0 ? (
        <p className="text-muted-foreground text-sm">No parameters added for this tab yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground text-left text-xs uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">Parameter</th>
                <th className="px-4 py-3 font-medium">Scale / Criteria</th>
                <th className="px-4 py-3 font-medium">Max Points</th>
                <th className="px-4 py-3 font-medium">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {activeTab.parameters.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 align-top font-medium">{p.name}</td>
                  <td className="px-4 py-3 align-top">
                    <div className="space-y-1.5">
                      {p.bands.map((b, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <span className="bg-muted flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
                            {b.points}
                          </span>
                          <span>{b.label}</span>
                        </div>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top font-semibold">{p.max_points}</td>
                  <td className="text-muted-foreground px-4 py-3 align-top text-xs">{p.source_note ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-muted-foreground text-xs">
        Contact your Vice President or the LCP for any discrepancies in scoring.
      </p>
    </div>
  );
}
