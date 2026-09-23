import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ClaimSlotButton } from "./claim-slot-button";

const PDP_TRIBE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president", "senior_manager"];

export default async function PdpTribesBrowsePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (PDP_TRIBE_MANAGER_ROLES.includes(user.role)) redirect("/pdp-tribes/console");
  if (user.role !== "junior_manager" || !user.team_member_id) redirect("/dashboard");

  const supabase = await createClient();
  const [{ data: categories }, { data: subcategories }, { data: myEnrollments }, { data: settings }] = await Promise.all([
    supabase.from("pdp_categories").select("*").eq("is_published", true).order("display_order"),
    supabase.from("pdp_subcategories").select("*").eq("is_published", true).order("display_order"),
    supabase.from("pdp_enrollments").select("*").eq("team_member_id", user.team_member_id).neq("status", "withdrawn"),
    supabase.from("pdp_settings").select("slot_claiming_enabled").eq("id", 1).single(),
  ]);
  const slotClaimingEnabled = settings?.slot_claiming_enabled ?? false;

  // Every JM needs an accurate remaining-seats count — not just what RLS
  // lets them see of *other* people's enrollment rows (which is
  // intentionally restricted to their own) — so this one query uses the
  // service-role client purely to count, never to expose whose seat it is.
  const subcategoryIds = (subcategories ?? []).map((s) => s.id);
  const admin = createAdminClient();
  const { data: activeEnrollments } =
    subcategoryIds.length > 0
      ? await admin.from("pdp_enrollments").select("subcategory_id").in("subcategory_id", subcategoryIds).neq("status", "withdrawn")
      : { data: [] as { subcategory_id: string }[] };

  const enrolledCountBySubcategory = new Map<string, number>();
  for (const e of activeEnrollments ?? []) {
    enrolledCountBySubcategory.set(e.subcategory_id, (enrolledCountBySubcategory.get(e.subcategory_id) ?? 0) + 1);
  }
  const myEnrollmentBySubcategory = new Map((myEnrollments ?? []).map((e) => [e.subcategory_id, e]));
  // At most one active enrollment per JM (enforced by a DB unique index) —
  // used to disable claiming on every other subcategory once they've
  // already picked one.
  const myActiveEnrollment = myEnrollments?.[0] ?? null;

  const subcategoriesByCategory = new Map<string, typeof subcategories>();
  for (const s of subcategories ?? []) {
    subcategoriesByCategory.set(s.category_id, [...(subcategoriesByCategory.get(s.category_id) ?? []), s]);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">PDP Tribes</h1>
        <p className="text-muted-foreground">
          {slotClaimingEnabled
            ? "Pick a subcategory to enroll in — first come, first served. Finish the resources, check in on your progress, and pass the quiz to earn your certificate."
            : "Browse the categories and subcategories on offer. Slot claiming isn't open yet — check back soon."}
        </p>
      </div>

      {!categories || categories.length === 0 ? (
        <p className="text-muted-foreground text-sm">No PDP Tribes are open yet.</p>
      ) : (
        categories.map((c) => {
          const subs = subcategoriesByCategory.get(c.id) ?? [];
          if (subs.length === 0) return null;
          return (
            <Card key={c.id}>
              <CardHeader>
                <CardTitle>{c.title}</CardTitle>
                {c.description && <p className="text-muted-foreground text-sm">{c.description}</p>}
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                {subs.map((s) => {
                  const enrolledCount = enrolledCountBySubcategory.get(s.id) ?? 0;
                  const remaining = s.slots - enrolledCount;
                  const myEnrollment = myEnrollmentBySubcategory.get(s.id);
                  const showClaimUi = slotClaimingEnabled || !!myEnrollment;
                  return (
                    <div key={s.id} className="flex flex-col gap-2 rounded-lg border p-4">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium">{s.title}</p>
                        {showClaimUi && (
                          <Badge variant={remaining > 0 ? "outline" : "destructive"}>
                            {remaining > 0 ? `${remaining} slot${remaining === 1 ? "" : "s"} left` : "Full"}
                          </Badge>
                        )}
                      </div>
                      {s.description && <p className="text-muted-foreground text-sm">{s.description}</p>}
                      {showClaimUi && (
                        <ClaimSlotButton
                          subcategoryId={s.id}
                          myEnrollmentId={myEnrollment?.id ?? null}
                          full={remaining <= 0}
                          enrolledElsewhere={!myEnrollment && !!myActiveEnrollment}
                        />
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}
