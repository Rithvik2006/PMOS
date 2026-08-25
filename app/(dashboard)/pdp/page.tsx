import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AddPdpDialog, EditPdpDialog } from "./pdp-dialogs";
import { RemovePdpButton } from "./remove-pdp-button";
import { isOrgManager } from "@/lib/auth/guards";
import type { Tables } from "@/lib/types/database.types";

const STATUS_LABELS: Record<string, string> = {
  not_started: "Not Started",
  ongoing: "Ongoing",
  completed: "Completed",
  on_hold: "On Hold",
};

function PdpCard({
  pdp,
  editable,
  isOverride = false,
}: {
  pdp: Tables<"personal_pdps">;
  editable: boolean;
  isOverride?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>{pdp.pdp_name}</span>
          <Badge variant="secondary">{STATUS_LABELS[pdp.status]}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {pdp.description && <p className="text-muted-foreground">{pdp.description}</p>}
        {pdp.action_steps && (
          <p>
            <span className="font-medium">Action steps: </span>
            {pdp.action_steps}
          </p>
        )}
        <div className="flex items-center gap-4">
          <span>Completion: {pdp.completion_percentage}%</span>
          {pdp.target_date && <span>Target: {pdp.target_date}</span>}
        </div>
        {editable && (
          <div className="flex gap-1 pt-2">
            <EditPdpDialog pdp={pdp} isOverride={isOverride} />
            <RemovePdpButton id={pdp.id} isOverride={isOverride} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default async function PersonalPdpPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const supabase = await createClient();

  if (user.role === "senior_manager") {
    const { data: pdps } = await supabase
      .from("personal_pdps")
      .select("*")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("created_at");

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">My Personal PDP</h1>
            <p className="text-muted-foreground">
              {pdps?.length ?? 0} of 2 active Personal Development Plans
            </p>
          </div>
          <AddPdpDialog disabled={(pdps?.length ?? 0) >= 2} />
        </div>

        {!pdps || pdps.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              No PDPs added yet. Choose from a predefined list or add a custom one.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {pdps.map((pdp) => (
              <PdpCard key={pdp.id} pdp={pdp} editable />
            ))}
          </div>
        )}
      </div>
    );
  }

  // vice_president / pm_manager / lcp / administrator — read-only, grouped by SM
  const smQuery = supabase.from("users").select("*").eq("role", "senior_manager").eq("is_active", true);
  const { data: seniorManagers } =
    user.role === "vice_president" && user.departmentIds.length > 0 && !isOrgManager(user)
      ? await smQuery.in("department_id", user.departmentIds).order("full_name")
      : await smQuery.order("full_name");

  const smIds = (seniorManagers ?? []).map((sm) => sm.id);
  const { data: pdps } =
    smIds.length > 0
      ? await supabase
          .from("personal_pdps")
          .select("*")
          .in("user_id", smIds)
          .eq("is_active", true)
          .order("created_at")
      : { data: [] as Tables<"personal_pdps">[] };

  const pdpsByUser = new Map<string, Tables<"personal_pdps">[]>();
  for (const pdp of pdps ?? []) {
    const list = pdpsByUser.get(pdp.user_id) ?? [];
    list.push(pdp);
    pdpsByUser.set(pdp.user_id, list);
  }

  const canOverride = isOrgManager(user);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Personal PDPs</h1>
        <p className="text-muted-foreground">
          {seniorManagers?.length ?? 0} Senior Manager{seniorManagers?.length === 1 ? "" : "s"}
          {canOverride && " · you can overwrite a Team Leader's entry with a reason"}
        </p>
      </div>

      {!seniorManagers || seniorManagers.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            No Senior Managers found.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {seniorManagers.map((sm) => {
            const smPdps = pdpsByUser.get(sm.id) ?? [];
            return (
              <div key={sm.id} className="space-y-2">
                <h2 className="text-lg font-medium">{sm.full_name}</h2>
                {smPdps.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No PDPs added yet.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {smPdps.map((pdp) => (
                      <PdpCard key={pdp.id} pdp={pdp} editable={canOverride} isOverride={canOverride} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
