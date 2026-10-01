"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOrgManager } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { clearArchivedHrefsCache, UNARCHIVABLE_HREFS } from "@/lib/archived-pages";
import { getAllNavPages } from "@/lib/visible-nav";

// Archives/un-archives a sidebar page. Returned as { error } rather than
// thrown, since production hides a thrown message behind a generic error.
export async function setPageArchived(href: string, archived: boolean): Promise<{ error: string | null }> {
  try {
    const actor = await requireOrgManager();
    if (UNARCHIVABLE_HREFS.includes(href)) throw new Error("This page can't be archived.");
    if (!getAllNavPages().some((p) => p.href === href)) throw new Error("Unknown page.");

    const supabase = await createClient();
    if (archived) {
      const { error } = await supabase
        .from("archived_pages")
        .upsert({ href, archived_by: actor.id }, { onConflict: "href" });
      if (error) throw new Error(error.message);
    } else {
      // .select() so an RLS-filtered delete (0 rows) isn't mistaken for success.
      const { error } = await supabase.from("archived_pages").delete().eq("href", href).select("href");
      if (error) throw new Error(error.message);
    }

    await logActivity({
      actor,
      module: "archived_pages",
      recordId: href,
      action: archived ? "archive" : "restore",
      newValue: { href, archived },
    });

    clearArchivedHrefsCache();
    revalidatePath("/", "layout");
    return { error: null };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed to update page" };
  }
}
