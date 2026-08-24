import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { IdentityCard } from "@/components/shared/identity-card";
import { TeamBuildingForm } from "./team-building-form";

const DISPLAY_FIELDS: { name: "team_song" | "team_values" | "team_goals" | "vision" | "mission"; label: string }[] = [
  { name: "team_song", label: "Team Song" },
  { name: "team_values", label: "Team Values" },
  { name: "team_goals", label: "Team Goals" },
  { name: "vision", label: "Vision" },
  { name: "mission", label: "Mission" },
];

export default async function TeamBuildingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "senior_manager" && user.role !== "junior_manager") redirect("/team-tracker");

  const supabase = await createClient();

  if (user.role === "junior_manager") {
    const { data: member } = user.team_member_id
      ? await supabase.from("team_members").select("team_id").eq("id", user.team_member_id).single()
      : { data: null };
    const { data: existing } = member
      ? await supabase.from("team_building").select("*").eq("team_id", member.team_id).maybeSingle()
      : { data: null };

    return (
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Team Identity</h1>
          <p className="text-muted-foreground">Your team&apos;s identity — name, values, vision, and more.</p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Team Profile</CardTitle>
          </CardHeader>
          <CardContent>
            {existing ? (
              <IdentityCard
                name={existing.team_name ?? "Untitled Team"}
                photoUrl={existing.team_picture_url}
                fields={DISPLAY_FIELDS.map(({ name, label }) => ({ label, value: existing[name] }))}
              />
            ) : (
              <p className="text-muted-foreground text-sm">Your Senior Manager hasn&apos;t set this up yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", user.id).single();

  const { data: existing } = team
    ? await supabase.from("team_building").select("*").eq("team_id", team.id).maybeSingle()
    : { data: null };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Team Building</h1>
        <p className="text-muted-foreground">Your team&apos;s identity — name, values, vision, and more.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Team Profile</CardTitle>
        </CardHeader>
        <CardContent>
          <TeamBuildingForm existing={existing} teamId={team?.id} />
        </CardContent>
      </Card>
    </div>
  );
}
