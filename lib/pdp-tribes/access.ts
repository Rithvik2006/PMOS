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
