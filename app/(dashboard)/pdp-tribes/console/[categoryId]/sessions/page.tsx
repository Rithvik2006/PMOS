import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BackLink } from "@/components/shared/back-link";
import { getSchedulableTribes, getSessionTargets, isPdpCategoryResponsible } from "@/lib/pdp-tribes/access";
import { AddEventDialog } from "@/app/(dashboard)/calendar/event-dialogs";
import { loadSessions, SessionsList } from "../../sessions-list";

const PDP_TRIBE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

// Every PDP session in a category: whole-category sessions and those of the
// subcategories the viewer is responsible for (all of them for PDP managers
// and the category's own responsibles), with RSVPs and attendance marking.
export default async function PdpCategorySessionsPage({ params }: { params: Promise<{ categoryId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const canManage = PDP_TRIBE_MANAGER_ROLES.includes(user.role);
  if (!canManage && user.role !== "senior_manager") redirect("/dashboard");

  const { categoryId } = await params;
  const supabase = await createClient();
  const admin = createAdminClient();
  const { data: category } = await supabase.from("pdp_categories").select("id, title").eq("id", categoryId).single();
  if (!category) notFound();
  if (!canManage && !(await isPdpCategoryResponsible(admin, user.id, categoryId))) redirect("/pdp-tribes/console");

  const [{ data: subs }, targets, myTribes] = await Promise.all([
    admin.from("pdp_subcategories").select("id").eq("category_id", categoryId),
    getSessionTargets(admin, user),
    getSchedulableTribes(admin, user),
  ]);
  const categoryTargets = targets.filter((t) => t.categoryId === categoryId);
  const ownsCategory = categoryTargets.some((t) => t.kind === "category");
  const allSubIds = (subs ?? []).map((s) => s.id);
  const mySubIds = ownsCategory ? allSubIds : myTribes.map((t) => t.id).filter((id) => allSubIds.includes(id));

  const sessions = await loadSessions(supabase, { categoryId, subcategoryIds: mySubIds, includeCategoryWide: true });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <BackLink href={`/pdp-tribes/console/${categoryId}`} label="Back to subcategories" />
          <h1 className="text-2xl font-semibold tracking-tight">{category.title} — Sessions</h1>
          <p className="text-muted-foreground">
            Sessions for the whole category reach every Junior Manager enrolled in any of its subcategories; subcategory
            sessions reach just that subcategory. Junior Managers RSVP themselves; record who came here.
          </p>
        </div>
        {categoryTargets.length > 0 && (
          <AddEventDialog
            role={user.role}
            tribes={categoryTargets}
            defaultTarget={categoryTargets[0]}
            triggerLabel="Schedule a session"
          />
        )}
      </div>
      <SessionsList
        sessions={sessions}
        emptyHint='No sessions yet. Schedule one here, or from the Calendar (Who can see this → "A PDP tribe").'
      />
    </div>
  );
}
