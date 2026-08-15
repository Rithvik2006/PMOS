import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TeamBuildingForm } from "./team-building-form";

export default async function TeamBuildingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "senior_manager") redirect("/team-tracker");

  const supabase = await createClient();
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
          <TeamBuildingForm existing={existing} />
        </CardContent>
      </Card>
    </div>
  );
}
