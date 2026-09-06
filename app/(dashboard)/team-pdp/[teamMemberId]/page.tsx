import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AddTeamPdpDialog,
  RemoveTeamPdpButton,
  AddActionStepDialog,
  EditActionStepDialog,
  ActionStepCheckbox,
  QuarterNotesDialog,
} from "./team-pdp-dialogs";
import { BackLink } from "@/components/shared/back-link";
import type { Tables } from "@/lib/types/database.types";

export default async function TeamMemberPdpPage({
  params,
}: {
  params: Promise<{ teamMemberId: string }>;
}) {
  const { teamMemberId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "senior_manager") redirect("/team-tracker");

  const supabase = await createClient();
  const { data: member } = await supabase
    .from("team_members")
    .select("*, teams!inner(team_leader_id)")
    .eq("id", teamMemberId)
    .single();

  if (!member || (member.teams as unknown as { team_leader_id: string }).team_leader_id !== user.id) {
    notFound();
  }

  const { data: pdps } = await supabase
    .from("team_pdps")
    .select("*")
    .eq("team_member_id", teamMemberId)
    .eq("is_active", true)
    .order("created_at");

  const pdpIds = (pdps ?? []).map((p) => p.id);
  const { data: quarters } =
    pdpIds.length > 0
      ? await supabase.from("team_pdp_quarters").select("*").in("team_pdp_id", pdpIds).order("quarter")
      : { data: [] as Tables<"team_pdp_quarters">[] };

  const quarterIds = (quarters ?? []).map((q) => q.id);
  const { data: actionSteps } =
    quarterIds.length > 0
      ? await supabase
          .from("team_pdp_action_steps")
          .select("*")
          .in("team_pdp_quarter_id", quarterIds)
          .order("step_order")
      : { data: [] as Tables<"team_pdp_action_steps">[] };

  const quartersByPdp = new Map<string, Tables<"team_pdp_quarters">[]>();
  for (const q of quarters ?? []) {
    const list = quartersByPdp.get(q.team_pdp_id) ?? [];
    list.push(q);
    quartersByPdp.set(q.team_pdp_id, list);
  }

  const stepsByQuarter = new Map<string, Tables<"team_pdp_action_steps">[]>();
  for (const s of actionSteps ?? []) {
    const list = stepsByQuarter.get(s.team_pdp_quarter_id) ?? [];
    list.push(s);
    stepsByQuarter.set(s.team_pdp_quarter_id, list);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <BackLink href="/team-pdp" label="Back to Team PDP" />
          <h1 className="text-2xl font-semibold tracking-tight">{member.full_name} — Team PDP</h1>
          <p className="text-muted-foreground">{pdps?.length ?? 0} of 2 active PDPs</p>
        </div>
        <AddTeamPdpDialog teamMemberId={teamMemberId} disabled={(pdps?.length ?? 0) >= 2} />
      </div>

      {!pdps || pdps.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">No PDPs added yet.</CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {pdps.map((pdp) => {
            const pdpQuarters = quartersByPdp.get(pdp.id) ?? [];
            const completedQuarterCount = pdpQuarters.filter((q) => {
              const steps = stepsByQuarter.get(q.id) ?? [];
              return steps.length > 0 && steps.every((s) => s.is_completed);
            }).length;

            return (
              <Card key={pdp.id}>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span>{pdp.pdp_name}</span>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">{completedQuarterCount}/2 quarters complete</Badge>
                      <RemoveTeamPdpButton id={pdp.id} />
                    </div>
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {pdpQuarters.map((quarter) => {
                    const steps = stepsByQuarter.get(quarter.id) ?? [];
                    const allDone = steps.length > 0 && steps.every((s) => s.is_completed);
                    return (
                      <div key={quarter.id} className="space-y-2 rounded-lg border p-3 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">Q{quarter.quarter}</span>
                          <Badge variant={allDone ? "default" : "outline"}>
                            {allDone ? "Done" : `${steps.filter((s) => s.is_completed).length}/${steps.length || 0}`}
                          </Badge>
                        </div>

                        <div className="space-y-2">
                          {steps.length === 0 ? (
                            <p className="text-muted-foreground text-xs">No action steps yet.</p>
                          ) : (
                            steps.map((step) => (
                              <div key={step.id} className="rounded-md border p-2">
                                <div className="flex items-start gap-2">
                                  <ActionStepCheckbox step={step} />
                                  <div className="min-w-0 flex-1">
                                    <p className={step.is_completed ? "line-through opacity-70" : undefined}>
                                      {step.step_text}
                                    </p>
                                    {step.kpi && (
                                      <p className="text-muted-foreground text-xs">
                                        <span className="font-medium">KPI:</span> {step.kpi}
                                      </p>
                                    )}
                                    {step.measure_of_success && (
                                      <p className="text-muted-foreground text-xs">
                                        <span className="font-medium">MoS:</span> {step.measure_of_success}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <div className="mt-1 flex justify-end">
                                  <EditActionStepDialog step={step} />
                                </div>
                              </div>
                            ))
                          )}
                        </div>

                        <div className="flex items-center justify-between pt-1">
                          <AddActionStepDialog teamPdpQuarterId={quarter.id} />
                          <QuarterNotesDialog
                            teamPdpQuarterId={quarter.id}
                            existingNotes={quarter.progress_notes}
                          />
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
