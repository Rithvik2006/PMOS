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
import { formatPeriod } from "@/lib/period";
import { BackLink } from "@/components/shared/back-link";
import { ApproveButton, RejectDialog } from "../approval-actions";

const ORG_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

export default async function RewardApprovalsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!ORG_MANAGER_ROLES.includes(user.role)) redirect("/rewards/console");

  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("reward_entries")
    .select(
      "*, team_member:team_members(full_name), awarder:users!reward_entries_awarded_by_fkey(full_name), task:reward_tasks(name)",
    )
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  return (
    <div className="space-y-6">
      <div>
        <BackLink href="/rewards/console" label="Back to Rewards" />
        <h1 className="text-2xl font-semibold tracking-tight">Reward Approvals</h1>
        <p className="text-muted-foreground">Points a Senior Manager awarded to their own Junior Managers.</p>
      </div>

      <Card>
        <CardContent className="p-0">
          {!rows || rows.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No pending entries.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Junior Manager</TableHead>
                  <TableHead>Awarded by</TableHead>
                  <TableHead>Task</TableHead>
                  <TableHead>Points</TableHead>
                  <TableHead>Month</TableHead>
                  <TableHead>Note</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.team_member?.full_name ?? "—"}</TableCell>
                    <TableCell>{r.awarder?.full_name ?? "—"}</TableCell>
                    <TableCell>{r.task?.name ?? "Manual"}</TableCell>
                    <TableCell>{r.points}</TableCell>
                    <TableCell>{formatPeriod(r.period)}</TableCell>
                    <TableCell className="text-muted-foreground max-w-[220px] text-sm">{r.note ?? "—"}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <ApproveButton id={r.id} />
                        <RejectDialog id={r.id} />
                      </div>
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
