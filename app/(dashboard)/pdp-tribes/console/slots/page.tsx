import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { BackLink } from "@/components/shared/back-link";
import { Badge } from "@/components/ui/badge";
import { SlotsOverview, type SlotsData } from "./slots-overview";

const PDP_TRIBE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

type MemberRow = {
  id: string;
  full_name: string;
  team: {
    id: string;
    department: { name: string } | null;
    leader: { full_name: string } | null;
  } | null;
};

// Org-wide view of PDP Tribe slots: who took which subcategory, how the
// picks split by department, what's left, and which Junior Managers still
// haven't picked. Org managers only — the numbers span every team, which a
// tribe-leading Senior Manager's RLS scope wouldn't return accurately.
export default async function PdpSlotsOverviewPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!PDP_TRIBE_MANAGER_ROLES.includes(user.role)) redirect("/pdp-tribes/console");

  const supabase = await createClient();
  const [{ data: categories }, { data: subcategories }, { data: enrollments }, { data: members }, { data: settings }] =
    await Promise.all([
      supabase.from("pdp_categories").select("id, title, display_order").order("display_order"),
      supabase
        .from("pdp_subcategories")
        .select("id, title, category_id, slots, is_published, display_order")
        .order("display_order"),
      supabase
        .from("pdp_enrollments")
        .select("subcategory_id, team_member_id, status, claimed_at")
        .neq("status", "withdrawn")
        .order("claimed_at"),
      supabase
        .from("team_members")
        .select(
          "id, full_name, team:teams(id, department:departments!teams_department_id_fkey(name), leader:users!teams_team_leader_id_fkey(full_name))",
        )
        .eq("is_active", true)
        .order("full_name"),
      supabase.from("pdp_settings").select("slot_claiming_enabled").eq("id", 1).single(),
    ]);

  const memberRows = (members ?? []) as unknown as MemberRow[];
  const toMember = (m: MemberRow) => ({
    id: m.id,
    name: m.full_name,
    department: m.team?.department?.name ?? "No department",
    teamId: m.team?.id ?? "none",
    teamLeader: m.team?.leader?.full_name ?? "No Team Leader",
  });
  const memberById = new Map(memberRows.map((m) => [m.id, toMember(m)]));

  const data: SlotsData = {
    categories: (categories ?? []).map((c) => ({ id: c.id, title: c.title })),
    subcategories: (subcategories ?? []).map((s) => ({
      id: s.id,
      categoryId: s.category_id,
      title: s.title,
      slots: s.slots,
      published: s.is_published,
    })),
    // An enrollment whose member is no longer active (resigned/removed) isn't
    // in memberById; keep it so the slot count stays honest, flagged inactive.
    enrollments: (enrollments ?? []).map((e) => {
      const m = memberById.get(e.team_member_id);
      return {
        subcategoryId: e.subcategory_id,
        memberId: e.team_member_id,
        name: m?.name ?? "Inactive member",
        department: m?.department ?? "Inactive",
        teamId: m?.teamId ?? "none",
        teamLeader: m?.teamLeader ?? "—",
        status: e.status,
        claimedAt: e.claimed_at,
        inactive: !m,
      };
    }),
    members: memberRows.map(toMember),
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <BackLink href="/pdp-tribes/console" label="Back to PDP Tribes" />
          <h1 className="text-2xl font-semibold tracking-tight">PDP Slots Overview</h1>
          <p className="text-muted-foreground">
            Who took which subcategory, how picks split by department, slots left, and who hasn&apos;t picked yet.
          </p>
        </div>
        <Badge variant={settings?.slot_claiming_enabled ? "success" : "outline"}>
          {settings?.slot_claiming_enabled ? "Slot claiming open" : "Slot claiming closed"}
        </Badge>
      </div>

      <SlotsOverview data={data} />
    </div>
  );
}
