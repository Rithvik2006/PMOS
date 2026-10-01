import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UNARCHIVABLE_HREFS } from "@/lib/archived-pages";
import { getAllNavPages } from "@/lib/visible-nav";
import { ArchivePageSwitch } from "./archive-page-switch";

export default async function PageVisibilityPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // 404 (not a redirect) for everyone else, so this page's existence isn't advertised.
  if (!isOrgManager(user)) notFound();

  const supabase = await createClient();
  const { data: archivedRows } = await supabase.from("archived_pages").select("href");
  const archived = new Set((archivedRows ?? []).map((r) => r.href));

  const pages = getAllNavPages().filter((p) => !UNARCHIVABLE_HREFS.includes(p.href));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Page Visibility</h1>
        <p className="text-muted-foreground">
          Archive a page to hide it from everyone except org managers. It disappears from their sidebar and its
          address shows &ldquo;not found&rdquo; — they aren&apos;t told it was archived. You still see it (marked
          Archived) and can open it. Changes can take a few seconds to reach everyone.
        </p>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Page</TableHead>
                <TableHead>Address</TableHead>
                <TableHead>Section</TableHead>
                <TableHead className="text-right">Archived</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pages.map((p) => (
                <TableRow key={p.href}>
                  <TableCell className="font-medium">{p.label}</TableCell>
                  <TableCell className="text-muted-foreground text-xs">{p.href}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">{p.section}</TableCell>
                  <TableCell className="text-right">
                    <ArchivePageSwitch href={p.href} label={p.label} archived={archived.has(p.href)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
