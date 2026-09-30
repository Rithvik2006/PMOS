import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CreateNewsletterDialog, EditNewsletterDialog, DeleteNewsletterButton } from "./newsletter-dialogs";

const NEWSLETTER_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

function formatMonth(issueMonth: string) {
  return new Date(`${issueMonth}T00:00:00`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export default async function NewslettersConsolePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!NEWSLETTER_MANAGER_ROLES.includes(user.role)) redirect("/dashboard");

  const supabase = await createClient();
  const [{ data: newsletters }, { data: departments }] = await Promise.all([
    supabase
      .from("newsletters")
      .select("*, department:departments(name)")
      .order("issue_month", { ascending: false }),
    supabase.from("departments").select("*").eq("is_active", true).order("name"),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Newsletters</h1>
          <p className="text-muted-foreground">
            Published on the public{" "}
            <Link href="/newsletters" target="_blank" className="underline">
              /newsletters
            </Link>{" "}
            page — no login required to view.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" nativeButton={false} render={<Link href="/newsletters/console/submissions" />}>
            View submissions
          </Button>
          <CreateNewsletterDialog departments={departments ?? []} />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All newsletters</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {!newsletters || newsletters.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No newsletters added yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Thumbnail</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Month</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {newsletters.map((n) => (
                  <TableRow key={n.id}>
                    <TableCell>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={n.thumbnail_url} alt={n.title} className="h-16 w-auto rounded border object-cover" />
                    </TableCell>
                    <TableCell className="font-medium">{n.title}</TableCell>
                    <TableCell>{n.department?.name ?? "—"}</TableCell>
                    <TableCell>{formatMonth(n.issue_month)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm" nativeButton={false} render={<a href={n.pdf_url} target="_blank" rel="noreferrer" />}>
                          Open
                        </Button>
                        <EditNewsletterDialog newsletter={n} departments={departments ?? []} />
                        <DeleteNewsletterButton id={n.id} title={n.title} thumbnailUrl={n.thumbnail_url} pdfUrl={n.pdf_url} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
