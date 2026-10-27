import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { BackLink } from "@/components/shared/back-link";
import { Button } from "@/components/ui/button";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSchedulableTribes } from "@/lib/pdp-tribes/access";
import { CreateSubcategoryDialog, EditSubcategoryDialog, DeleteSubcategoryButton } from "./subcategory-dialogs";

const PDP_TRIBE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

export default async function PdpCategoryConsolePage({
  params,
}: {
  params: Promise<{ categoryId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const canManage = PDP_TRIBE_MANAGER_ROLES.includes(user.role);
  const isTribeLeader = user.role === "senior_manager";
  if (!canManage && !isTribeLeader) redirect("/dashboard");

  const { categoryId } = await params;
  const supabase = await createClient();

  const { data: category } = await supabase
    .from("pdp_categories")
    .select("*, tribe_leaders:pdp_category_tribe_leaders(user:users(id, full_name))")
    .eq("id", categoryId)
    .single();
  if (!category) notFound();
  // A category's responsible sees all of its tribes; someone responsible
  // for only some tribes in it sees just those.
  const isCategoryLeader = category.tribe_leaders.some((l) => l.user?.id === user.id);
  const myTribeIds =
    canManage || isCategoryLeader ? null : new Set((await getSchedulableTribes(createAdminClient(), user)).map((t) => t.id));

  const [{ data: subcategories }, { data: seniorManagers }, { data: templates }, { data: enrollmentCounts }] =
    await Promise.all([
      myTribeIds
        ? supabase
            .from("pdp_subcategories")
            .select("*, tribe_leaders:pdp_subcategory_tribe_leaders(user:users(id, full_name))")
            .eq("category_id", categoryId)
            .in("id", [...myTribeIds].length > 0 ? [...myTribeIds] : ["00000000-0000-0000-0000-000000000000"])
            .order("display_order")
        : supabase
            .from("pdp_subcategories")
            .select("*, tribe_leaders:pdp_subcategory_tribe_leaders(user:users(id, full_name))")
            .eq("category_id", categoryId)
            .order("display_order"),
      canManage
        ? supabase.from("users").select("id, full_name").eq("role", "senior_manager").eq("is_active", true).order("full_name")
        : Promise.resolve({ data: [] }),
      canManage
        ? supabase.from("pdp_certificate_templates").select("id, title").order("title")
        : Promise.resolve({ data: [] }),
      supabase.from("pdp_enrollments").select("subcategory_id").neq("status", "withdrawn"),
    ]);

  if (myTribeIds && (subcategories ?? []).length === 0) redirect("/pdp-tribes/console");

  const enrolledCountBySubcategory = new Map<string, number>();
  for (const e of enrollmentCounts ?? []) {
    enrolledCountBySubcategory.set(e.subcategory_id, (enrolledCountBySubcategory.get(e.subcategory_id) ?? 0) + 1);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <BackLink href="/pdp-tribes/console" label="Back to categories" />
          <h1 className="text-2xl font-semibold tracking-tight">{category.title}</h1>
          <p className="text-muted-foreground">
            Tribe responsible:{" "}
            {category.tribe_leaders.length > 0
              ? category.tribe_leaders.map((l) => l.user?.full_name).filter(Boolean).join(", ")
              : "Unassigned"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" nativeButton={false} render={<Link href={`/pdp-tribes/console/${categoryId}/sessions`} prefetch={false} />}>
            Sessions
          </Button>
          {canManage && (
            <CreateSubcategoryDialog categoryId={categoryId} seniorManagers={seniorManagers ?? []} templates={templates ?? []} />
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Subcategories</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {!subcategories || subcategories.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No subcategories yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Tribe responsible</TableHead>
                  <TableHead>Slots</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subcategories.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">
                      <Link href={`/pdp-tribes/console/${categoryId}/${s.id}/build`} prefetch={false} className="hover:underline">
                        {s.title}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {s.tribe_leaders.length > 0
                        ? s.tribe_leaders.map((l) => l.user?.full_name).filter(Boolean).join(", ")
                        : "(category default)"}
                    </TableCell>
                    <TableCell>
                      {enrolledCountBySubcategory.get(s.id) ?? 0} / {s.slots}
                    </TableCell>
                    <TableCell>
                      <Badge variant={s.is_published ? "success" : "outline"}>
                        {s.is_published ? "Published" : "Draft"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Link
                          href={`/pdp-tribes/console/${categoryId}/${s.id}/progress`}
                          className="text-primary text-sm hover:underline mr-2 self-center"
                        >
                          Progress
                        </Link>
                        <Link
                          href={`/pdp-tribes/console/${categoryId}/${s.id}/sessions`}
                          className="text-primary text-sm hover:underline mr-2 self-center"
                        >
                          Sessions
                        </Link>
                        {canManage && (
                          <EditSubcategoryDialog
                            subcategory={s}
                            seniorManagers={seniorManagers ?? []}
                            templates={templates ?? []}
                          />
                        )}
                        {canManage && <DeleteSubcategoryButton id={s.id} title={s.title} />}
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
