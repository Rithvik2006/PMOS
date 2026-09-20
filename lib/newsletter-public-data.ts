import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Backs the public (no-login) /newsletters page — same "trusted server
// code, no anon RLS needed" basis as lib/rewards-public-data.ts.

export type PublicNewsletter = {
  id: string;
  title: string;
  issue_month: string;
  thumbnail_url: string;
  pdf_url: string;
  department_name: string | null;
};

export async function getPublicNewsletters(): Promise<PublicNewsletter[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("newsletters")
    .select("id, title, issue_month, thumbnail_url, pdf_url, department:departments(name)")
    .order("issue_month", { ascending: false });

  return (data ?? []).map((n) => ({
    id: n.id,
    title: n.title,
    issue_month: n.issue_month,
    thumbnail_url: n.thumbnail_url,
    pdf_url: n.pdf_url,
    department_name: n.department?.name ?? null,
  }));
}
