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
