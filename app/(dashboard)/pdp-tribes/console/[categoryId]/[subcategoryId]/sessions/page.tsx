import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BackLink } from "@/components/shared/back-link";
import { getEffectiveTribeLeaderIds, getSessionTargets } from "@/lib/pdp-tribes/access";
import { AddEventDialog } from "@/app/(dashboard)/calendar/event-dialogs";
import { loadSessions, SessionsList } from "../../../sessions-list";

const PDP_TRIBE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

// One subcategory's sessions, plus the whole-category sessions its Junior
// Managers are also part of, with RSVPs and attendance marking.
export default async function PdpSubcategorySessionsPage({
  params,
}: {
  params: Promise<{ categoryId: string; subcategoryId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const canManage = PDP_TRIBE_MANAGER_ROLES.includes(user.role);
  if (!canManage && user.role !== "senior_manager") redirect("/dashboard");

  const { categoryId, subcategoryId } = await params;
  const supabase = await createClient();
  const { data: subcategory } = await supabase
    .from("pdp_subcategories")
    .select("id, title, category_id")
    .eq("id", subcategoryId)
    .single();
  if (!subcategory) notFound();
  if (!canManage) {
    const leaderIds = await getEffectiveTribeLeaderIds(supabase, subcategoryId, subcategory.category_id);
    if (!leaderIds.includes(user.id)) redirect("/pdp-tribes/console");
  }

  const [sessions, targets] = await Promise.all([
    loadSessions(supabase, { categoryId: subcategory.category_id, subcategoryIds: [subcategoryId], includeCategoryWide: true }),
    getSessionTargets(createAdminClient(), user),
  ]);
  const scheduleTargets = targets.filter(
    (t) => (t.kind === "subcategory" && t.id === subcategoryId) || (t.kind === "category" && t.id === subcategory.category_id),
  );
  const defaultTarget = scheduleTargets.find((t) => t.kind === "subcategory") ?? scheduleTargets[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <BackLink href={`/pdp-tribes/console/${categoryId}`} label="Back to subcategories" />
          <h1 className="text-2xl font-semibold tracking-tight">{subcategory.title} — Sessions</h1>
          <p className="text-muted-foreground">
            This subcategory&apos;s sessions and the whole-category sessions its Junior Managers are part of. They RSVP
            themselves; record who came here.
          </p>
        </div>
        {defaultTarget && (
          <AddEventDialog role={user.role} tribes={scheduleTargets} defaultTarget={defaultTarget} triggerLabel="Schedule a session" />
        )}
      </div>
      <SessionsList
        sessions={sessions}
        emptyHint='No sessions yet. Schedule one here, or from the Calendar (Who can see this → "A PDP tribe").'
      />
    </div>
  );
}
