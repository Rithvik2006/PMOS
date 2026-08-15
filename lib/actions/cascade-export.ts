"use server";

import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";

// Returns everything that would be permanently destroyed by cascade-deleting
// a users or departments row — every table reachable by following the
// schema's ON DELETE CASCADE chain from that row — so the UI can offer a
// CSV export before the user confirms an irreversible delete.
export async function getCascadeExportData(
  table: "users" | "departments",
  id: string,
): Promise<Record<string, Record<string, unknown>[]>> {
  await requireRole("administrator", "lcp", "pm_manager");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("export_cascade_related", {
    p_table: table,
    p_id: id,
  });

  if (error) throw new Error(error.message);
  return (data ?? {}) as Record<string, Record<string, unknown>[]>;
}
