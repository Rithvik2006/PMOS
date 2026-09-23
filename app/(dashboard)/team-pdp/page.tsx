import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function TeamPdpListPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "senior_manager") redirect("/team-tracker");

  const supabase = await createClient();
  const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", user.id).single();

  const { data: members } = team
    ? await supabase
        .from("team_members")
        .select("*")
        .eq("team_id", team.id)
        .eq("is_active", true)
        .order("full_name")
    : { data: [] };

  const memberIds = (members ?? []).map((m) => m.id);
  const { data: pdps } =
    memberIds.length > 0
      ? await supabase.from("team_pdps").select("id, team_member_id").in("team_member_id", memberIds).eq("is_active", true)
      : { data: [] as { id: string; team_member_id: string }[] };

  const pdpCountByMember = new Map<string, number>();
  for (const p of pdps ?? []) {
    pdpCountByMember.set(p.team_member_id, (pdpCountByMember.get(p.team_member_id) ?? 0) + 1);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Team PDP</h1>
        <p className="text-muted-foreground">Manage each Junior Manager&apos;s Personal Development Plans</p>
      </div>
      <Card>
        <CardContent className="p-0">
          {!members || members.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No Junior Managers on your team yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Junior Manager</TableHead>
                  <TableHead>PDPs</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="font-medium">{m.full_name}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{pdpCountByMember.get(m.id) ?? 0} of 2</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Link href={`/team-pdp/${m.id}`} prefetch={false} className="text-sm text-primary underline">
                        Manage PDPs
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
