import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { isOrgManager } from "@/lib/auth/guards";
import { CreateCategoryDialog, EditCategoryDialog, DeleteCategoryButton } from "./category-dialogs";

const PDP_TRIBE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

export default async function PdpTribesConsolePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const canManage = PDP_TRIBE_MANAGER_ROLES.includes(user.role);
  const isTribeLeader = user.role === "senior_manager";
  if (!canManage && !isTribeLeader) redirect("/dashboard");

  const supabase = await createClient();
  const orgManager = isOrgManager(user) || canManage;

  const categoriesQuery = supabase
    .from("pdp_categories")
    .select("*, tribe_responsible:users!pdp_categories_tribe_responsible_id_fkey(full_name)")
    .order("display_order");
  const { data: categories } = orgManager
    ? await categoriesQuery
    : await categoriesQuery.eq("tribe_responsible_id", user.id);

  const { data: seniorManagers } = canManage
    ? await supabase.from("users").select("id, full_name").eq("role", "senior_manager").eq("is_active", true).order("full_name")
    : { data: [] };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">PDP Tribes</h1>
          <p className="text-muted-foreground">
            {canManage
              ? "Categories, led by a tribe-responsible Senior Manager, hold subcategories Junior Managers can enroll in."
              : "Categories and subcategories you're the tribe responsible for."}
          </p>
        </div>
        <div className="flex gap-2">
          {canManage && (
            <Button variant="outline" nativeButton={false} render={<Link href="/pdp-tribes/console/certificate-templates" />}>
              Certificate templates
            </Button>
          )}
          {canManage && <CreateCategoryDialog seniorManagers={seniorManagers ?? []} />}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Categories</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {!categories || categories.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No categories yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Tribe responsible</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">
                      <Link href={`/pdp-tribes/console/${c.id}`} className="hover:underline">
                        {c.title}
                      </Link>
                    </TableCell>
                    <TableCell>{c.tribe_responsible?.full_name ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant={c.is_published ? "success" : "outline"}>
                        {c.is_published ? "Published" : "Draft"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {canManage && <EditCategoryDialog category={c} seniorManagers={seniorManagers ?? []} />}
                        {canManage && <DeleteCategoryButton id={c.id} title={c.title} />}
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
