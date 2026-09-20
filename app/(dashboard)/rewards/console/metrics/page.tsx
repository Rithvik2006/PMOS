import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { BackLink } from "@/components/shared/back-link";
import {
  CreateTabDialog,
  EditTabDialog,
  DeleteTabButton,
  CreateParameterDialog,
  BulkAddParametersDialog,
  EditParameterDialog,
  DeleteParameterButton,
} from "./metrics-dialogs";

const ORG_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

export default async function RnrMetricsConsolePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!ORG_MANAGER_ROLES.includes(user.role)) redirect("/rewards/console");

  const supabase = await createClient();
  const [{ data: tabs }, { data: parameters }] = await Promise.all([
    supabase.from("rnr_metric_tabs").select("*").order("tab_order"),
    supabase.from("rnr_metric_parameters").select("*").order("parameter_order"),
  ]);

  const parametersByTab = new Map<string, typeof parameters>();
  for (const p of parameters ?? []) {
    const list = parametersByTab.get(p.tab_id) ?? [];
    list.push(p);
    parametersByTab.set(p.tab_id, list);
  }

  const tabOptions = (tabs ?? []).map((t) => ({ id: t.id, label: t.label }));

  return (
    <div className="space-y-6">
      <div>
        <BackLink href="/rewards/console" label="Back to Rewards" />
        <h1 className="text-2xl font-semibold tracking-tight">RnR Metrics</h1>
        <p className="text-muted-foreground">
          Shown on the public{" "}
          <a href="/rewards/metrics" target="_blank" rel="noreferrer" className="underline">
            /rewards/metrics
          </a>{" "}
          page — no login required to view. Each tab holds a table of scoring parameters.
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Tabs</CardTitle>
          <CreateTabDialog />
        </CardHeader>
        <CardContent className="p-0">
          {!tabs || tabs.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No tabs added yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Label</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tabs.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium">{t.label}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <EditTabDialog tab={t} />
                        <DeleteTabButton id={t.id} label={t.label} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {(tabs ?? []).map((t) => {
        const params = parametersByTab.get(t.id) ?? [];
        return (
          <Card key={t.id}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>{t.label} parameters</CardTitle>
              <div className="flex gap-2">
                <BulkAddParametersDialog tabId={t.id} />
                <CreateParameterDialog tabId={t.id} tabs={tabOptions} />
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {params.length === 0 ? (
                <p className="text-muted-foreground p-6 text-sm">No parameters added yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Parameter</TableHead>
                      <TableHead>Bands</TableHead>
                      <TableHead>Max Points</TableHead>
                      <TableHead>Source</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {params.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.name}</TableCell>
                        <TableCell className="text-muted-foreground text-xs">
                          {((p.bands as { points: number; label: string }[] | null) ?? [])
                            .map((b) => `${b.points} · ${b.label}`)
                            .join(", ")}
                        </TableCell>
                        <TableCell>{p.max_points}</TableCell>
                        <TableCell className="text-muted-foreground text-xs">{p.source_note ?? "—"}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <EditParameterDialog parameter={p} tabs={tabOptions} />
                            <DeleteParameterButton id={p.id} name={p.name} />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
