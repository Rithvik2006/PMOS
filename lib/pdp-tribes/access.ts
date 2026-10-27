import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database.types";

// A subcategory's own tribe leaders, if any have been assigned, override the
// parent category's leaders entirely (not merged) — same fallback semantics
// as app.is_pdp_tribe_leader() in RLS.
export async function getEffectiveTribeLeaderIds(
  supabase: SupabaseClient<Database>,
  subcategoryId: string,
  categoryId?: string,
): Promise<string[]> {
  const { data: subLeaders } = await supabase
    .from("pdp_subcategory_tribe_leaders")
    .select("user_id")
    .eq("subcategory_id", subcategoryId);
  if (subLeaders && subLeaders.length > 0) return subLeaders.map((l) => l.user_id);

  let catId = categoryId;
  if (!catId) {
    const { data: sub } = await supabase
      .from("pdp_subcategories")
      .select("category_id")
      .eq("id", subcategoryId)
      .maybeSingle();
    catId = sub?.category_id;
  }
  if (!catId) return [];

  const { data: catLeaders } = await supabase
    .from("pdp_category_tribe_leaders")
    .select("user_id")
    .eq("category_id", catId);
  return (catLeaders ?? []).map((l) => l.user_id);
}

export type SchedulableTribe = { id: string; title: string };

// Tribes (subcategories) someone can put sessions in the calendar for: every
// tribe for PDP managers (admin, LCP, PM Managers, VPs), otherwise the ones
// they're an effective tribe responsible of. Pass a service-role client:
// the leader tables are read across the whole org.
export async function getSchedulableTribes(
  admin: SupabaseClient<Database>,
  user: { id: string; role: string },
): Promise<SchedulableTribe[]> {
  const broad = ["administrator", "pm_manager", "lcp", "vice_president"].includes(user.role);
  if (!broad && user.role !== "senior_manager") return [];
  const [{ data: subs }, { data: subLeaders }, { data: catLeaders }] = await Promise.all([
    admin.from("pdp_subcategories").select("id, title, category_id, category:pdp_categories(title)").order("display_order"),
    admin.from("pdp_subcategory_tribe_leaders").select("subcategory_id, user_id"),
    admin.from("pdp_category_tribe_leaders").select("category_id, user_id"),
  ]);
  const ownLeaders = new Map<string, string[]>();
  for (const l of subLeaders ?? []) ownLeaders.set(l.subcategory_id, [...(ownLeaders.get(l.subcategory_id) ?? []), l.user_id]);
  const myCategories = new Set((catLeaders ?? []).filter((l) => l.user_id === user.id).map((l) => l.category_id));
  return (subs ?? [])
    .filter((s) => {
      if (broad) return true;
      const own = ownLeaders.get(s.id);
      return own && own.length > 0 ? own.includes(user.id) : myCategories.has(s.category_id);
    })
    .map((s) => {
      const category = (s.category as unknown as { title: string } | null)?.title;
      return { id: s.id, title: category ? `${category} · ${s.title}` : s.title };
    });
}

// Where someone can schedule a PDP session: a whole category (PDP managers,
// or that category's own responsibles) or a single subcategory (as above).
export type SessionTarget = {
  kind: "category" | "subcategory";
  id: string;
  categoryId: string;
  title: string;
};

export async function getSessionTargets(
  admin: SupabaseClient<Database>,
  user: { id: string; role: string },
): Promise<SessionTarget[]> {
  const broad = ["administrator", "pm_manager", "lcp", "vice_president"].includes(user.role);
  if (!broad && user.role !== "senior_manager") return [];
  const [{ data: categories }, { data: catLeaders }, { data: subs }, tribes] = await Promise.all([
    admin.from("pdp_categories").select("id, title").order("display_order"),
    admin.from("pdp_category_tribe_leaders").select("category_id").eq("user_id", user.id),
    admin.from("pdp_subcategories").select("id, category_id"),
    getSchedulableTribes(admin, user),
  ]);
  const owned = new Set((catLeaders ?? []).map((l) => l.category_id));
  const categoryOfSub = new Map((subs ?? []).map((s) => [s.id, s.category_id]));
  return [
    ...(categories ?? [])
      .filter((c) => broad || owned.has(c.id))
      .map((c) => ({ kind: "category" as const, id: c.id, categoryId: c.id, title: `${c.title} (whole category)` })),
    ...tribes.map((t) => ({ kind: "subcategory" as const, id: t.id, categoryId: categoryOfSub.get(t.id) ?? "", title: t.title })),
  ];
}

// Whether someone is a responsible anywhere in a category — of the category
// itself or of any of its subcategories. Mirrors
// app.is_pdp_category_responsible() in RLS.
export async function isPdpCategoryResponsible(
  admin: SupabaseClient<Database>,
  userId: string,
  categoryId: string,
): Promise<boolean> {
  const [{ data: catLead }, { data: subs }] = await Promise.all([
    admin.from("pdp_category_tribe_leaders").select("user_id").eq("category_id", categoryId).eq("user_id", userId).maybeSingle(),
    admin.from("pdp_subcategories").select("id").eq("category_id", categoryId),
  ]);
  if (catLead) return true;
  const subIds = (subs ?? []).map((s) => s.id);
  if (subIds.length === 0) return false;
  const { data: subLead } = await admin
    .from("pdp_subcategory_tribe_leaders")
    .select("user_id")
    .eq("user_id", userId)
    .in("subcategory_id", subIds)
    .limit(1);
  return (subLead ?? []).length > 0;
}
