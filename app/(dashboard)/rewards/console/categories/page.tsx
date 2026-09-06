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
import {
  AddRewardTaskCategoryDialog,
  EditRewardTaskCategoryDialog,
  RemoveRewardTaskCategoryButton,
} from "./category-dialogs";
import { AddRewardTaskDialog, EditRewardTaskDialog, RemoveRewardTaskButton } from "./task-dialogs";
import { BulkImportTasksDialog } from "./bulk-import-tasks-dialog";
import { BackLink } from "@/components/shared/back-link";

const ORG_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

export default async function RewardCategoriesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!ORG_MANAGER_ROLES.includes(user.role)) redirect("/rewards/console");

  const supabase = await createClient();
  const [{ data: categories }, { data: tasksRaw }] = await Promise.all([
    supabase.from("reward_task_categories").select("*").order("name"),
    supabase
      .from("reward_tasks")
      .select("*, category:reward_task_categories(name)")
      .order("name"),
  ]);
  const tasks = tasksRaw ?? [];
  const categoryOptions = (categories ?? []).map((c) => ({ id: c.id, name: c.name }));

  return (
    <div className="space-y-6">
      <div>
        <BackLink href="/rewards/console" label="Back to Rewards" />
        <h1 className="text-2xl font-semibold tracking-tight">Reward Categories &amp; Tasks</h1>
        <p className="text-muted-foreground">
          Categories group tasks (e.g. Business Development, Membership). A task from any category
          can be awarded to a member of any department.
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Categories</CardTitle>
          <AddRewardTaskCategoryDialog />
        </CardHeader>
        <CardContent className="p-0">
          {!categories || categories.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No categories added yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <EditRewardTaskCategoryDialog category={c} />
                        <RemoveRewardTaskCategoryButton id={c.id} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Tasks</CardTitle>
          <div className="flex items-center gap-2">
            <BulkImportTasksDialog />
            <AddRewardTaskDialog categories={categoryOptions} />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {tasks.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No tasks added yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Points</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tasks.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium">{t.name}</TableCell>
                    <TableCell>{t.points_value}</TableCell>
                    <TableCell>{t.category?.name ?? "—"}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <EditRewardTaskDialog task={t} categories={categoryOptions} />
                        <RemoveRewardTaskButton id={t.id} />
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
