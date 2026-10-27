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
import { createAdminClient } from "@/lib/supabase/admin";
import { getSchedulableTribes } from "@/lib/pdp-tribes/access";
import { CreateCategoryDialog, EditCategoryDialog, DeleteCategoryButton } from "./category-dialogs";
import { SlotClaimingToggle } from "./slot-claiming-toggle";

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
    .select("*, tribe_leaders:pdp_category_tribe_leaders(user:users(id, full_name))")
    .order("display_order");
  let categories;
  if (orgManager) {
    ({ data: categories } = await categoriesQuery);
  } else {
    // Categories they lead, plus the categories of any single tribe
    // (subcategory) they're the responsible for.
    const [{ data: ledCategories }, myTribes] = await Promise.all([
      supabase.from("pdp_category_tribe_leaders").select("category_id").eq("user_id", user.id),
      getSchedulableTribes(createAdminClient(), user),
    ]);
    const { data: tribeCategories } =
      myTribes.length > 0
        ? await supabase.from("pdp_subcategories").select("category_id").in("id", myTribes.map((t) => t.id))
        : { data: [] as { category_id: string }[] };
    const ledCategoryIds = [
      ...new Set([...(ledCategories ?? []).map((l) => l.category_id), ...(tribeCategories ?? []).map((s) => s.category_id)]),
    ];
    ({ data: categories } = ledCategoryIds.length > 0 ? await categoriesQuery.in("id", ledCategoryIds) : { data: [] });
  }

  const { data: seniorManagers } = canManage
    ? await supabase.from("users").select("id, full_name").eq("role", "senior_manager").eq("is_active", true).order("full_name")
    : { data: [] };

  const { data: settings } = canManage
    ? await supabase.from("pdp_settings").select("slot_claiming_enabled").eq("id", 1).single()
    : { data: null };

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
        <div className="flex items-center gap-4">
          {canManage && <SlotClaimingToggle enabled={settings?.slot_claiming_enabled ?? false} />}
          {canManage && (
            <Button variant="outline" nativeButton={false} render={<Link href="/pdp-tribes/console/slots" />}>
              Slots overview
            </Button>
          )}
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
                      <Link href={`/pdp-tribes/console/${c.id}`} prefetch={false} className="hover:underline">
                        {c.title}
                      </Link>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {c.tribe_leaders.length > 0
                        ? c.tribe_leaders.map((l) => l.user?.full_name).filter(Boolean).join(", ")
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={c.is_published ? "success" : "outline"}>
                        {c.is_published ? "Published" : "Draft"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Link
                          href={`/pdp-tribes/console/${c.id}/sessions`}
                          prefetch={false}
                          className="text-primary mr-2 self-center text-sm hover:underline"
                        >
                          Sessions
                        </Link>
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
