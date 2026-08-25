import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AddStrikeDialog, RemoveStrikeButton } from "./strike-dialogs";
import { strikeCountBadgeVariant } from "@/lib/validation/strikes";
import { isOrgManager } from "@/lib/auth/guards";
import type { Tables } from "@/lib/types/database.types";

export default async function StrikesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const canManage =
    user.role === "administrator" ||
    user.role === "pm_manager" ||
    user.role === "lcp" ||
    user.role === "vice_president";
  // Senior Managers can view (their own team's strikes only) but not
  // issue/remove — lib/actions/strikes.ts's STRIKE_ISSUER_ROLES rejects
  // that server-side regardless, this is just the matching read scope.
  if (!canManage && user.role !== "senior_manager") redirect("/dashboard");

  const supabase = await createClient();

  const teamsQuery = supabase.from("teams").select("*, team_leader:users!teams_team_leader_id_fkey(id, full_name)");
  const { data: teams } =
    user.role === "senior_manager"
      ? await teamsQuery.eq("team_leader_id", user.id)
      : user.role === "vice_president" && user.departmentIds.length > 0 && !isOrgManager(user)
        ? await teamsQuery.in("department_id", user.departmentIds)
        : await teamsQuery;

  const teamIds = (teams ?? []).map((t) => t.id);
  const { data: members } =
    teamIds.length > 0
      ? await supabase.from("team_members").select("*").in("team_id", teamIds).eq("is_active", true).order("full_name")
      : { data: [] as Tables<"team_members">[] };

  const memberIds = (members ?? []).map((m) => m.id);
  const smSubjects = (teams ?? [])
    .filter((t) => t.team_leader)
    .map((t) => ({ id: t.team_leader!.id, full_name: t.team_leader!.full_name, teamId: t.id }));
  const jmSubjects = (members ?? []).map((m) => ({ id: m.id, full_name: m.full_name, teamId: m.team_id }));

  const smIds = smSubjects.map((s) => s.id);
  const [{ data: smStrikes }, { data: jmStrikes }] = await Promise.all([
    smIds.length > 0
      ? supabase.from("strikes").select("*").in("user_id", smIds).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as Tables<"strikes">[] }),
    memberIds.length > 0
      ? supabase.from("strikes").select("*").in("team_member_id", memberIds).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as Tables<"strikes">[] }),
  ]);

  const strikesBySm = new Map<string, Tables<"strikes">[]>();
  for (const s of smStrikes ?? []) {
    if (!s.user_id) continue;
    const list = strikesBySm.get(s.user_id) ?? [];
    list.push(s);
    strikesBySm.set(s.user_id, list);
  }
  const strikesByJm = new Map<string, Tables<"strikes">[]>();
  for (const s of jmStrikes ?? []) {
    if (!s.team_member_id) continue;
    const list = strikesByJm.get(s.team_member_id) ?? [];
    list.push(s);
    strikesByJm.set(s.team_member_id, list);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Strikes</h1>
          <p className="text-muted-foreground">
            {canManage
              ? "Issue and track strikes/penalties, with a reason for each."
              : "Strikes against you and your team, with a reason for each."}
          </p>
        </div>
        {canManage && <AddStrikeDialog jmSubjects={jmSubjects} smSubjects={smSubjects} />}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Senior Managers</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {smSubjects.length === 0 ? (
            <p className="text-muted-foreground text-sm">No Senior Managers found.</p>
          ) : (
            smSubjects.map((sm) => {
              const smStrikeList = strikesBySm.get(sm.id) ?? [];
              return (
                <div key={sm.id} className="space-y-2 rounded-md border p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{sm.full_name}</span>
                    <Badge variant={strikeCountBadgeVariant(smStrikeList.length)}>
                      {smStrikeList.length} strike{smStrikeList.length === 1 ? "" : "s"}
                    </Badge>
                  </div>
                  {smStrikeList.length > 0 && (
                    <ul className="space-y-1">
                      {smStrikeList.map((s) => (
                        <li key={s.id} className="flex items-center justify-between gap-2 text-sm">
                          <span className="text-muted-foreground">
                            {s.reason} — {new Date(s.created_at).toLocaleDateString()}
                          </span>
                          {canManage && <RemoveStrikeButton id={s.id} />}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Junior Managers</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {jmSubjects.length === 0 ? (
            <p className="text-muted-foreground text-sm">No Junior Managers found.</p>
          ) : (
            jmSubjects.map((jm) => {
              const jmStrikeList = strikesByJm.get(jm.id) ?? [];
              return (
                <div key={jm.id} className="space-y-2 rounded-md border p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{jm.full_name}</span>
                    <Badge variant={strikeCountBadgeVariant(jmStrikeList.length)}>
                      {jmStrikeList.length} strike{jmStrikeList.length === 1 ? "" : "s"}
                    </Badge>
                  </div>
                  {jmStrikeList.length > 0 && (
                    <ul className="space-y-1">
                      {jmStrikeList.map((s) => (
                        <li key={s.id} className="flex items-center justify-between gap-2 text-sm">
                          <span className="text-muted-foreground">
                            {s.reason} — {new Date(s.created_at).toLocaleDateString()}
                          </span>
                          {canManage && <RemoveStrikeButton id={s.id} />}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
