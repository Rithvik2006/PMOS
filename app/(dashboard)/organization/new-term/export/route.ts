import { getCurrentUser } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildDataExport } from "@/lib/new-term";

export const maxDuration = 300;

// Every table in TEA as one Excel workbook. Administrators only.
export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "administrator") return new Response("Not found", { status: 404 });

  const { bytes, tables, files } = await buildDataExport();
  await createAdminClient()
    .from("term_reset_events")
    .insert({
      kind: "data_export",
      actor_id: user.id,
      actor_name: user.full_name,
      details: { tables: tables.length, rows: tables.reduce((n, t) => n + t.row_count, 0), files },
    });

  const day = new Date().toISOString().slice(0, 10);
  return new Response(bytes as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="TEA-data-${day}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
