import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { mesAccess } from "@/lib/mes/access";
import { mesDirectory, mesImports } from "@/lib/mes/server";
import { mesImportDate, mesReportPath } from "@/lib/mes/links";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MesUpload } from "./mes-upload";

export default async function MesExtractorPage({ searchParams }: {
  searchParams: Promise<{ id?: string; scope?: string; names?: string }>;
}) {
  const access = mesAccess(await getCurrentUser());
  if (!access.view) notFound();
  const { id, scope, names } = await searchParams;
  if (id) redirect(mesReportPath(id, scope, names === "1"));

  const [imports, directory] = await Promise.all([
    mesImports(),
    access.upload ? mesDirectory(access.namedUpload) : null,
  ]);
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">MES Extractor</h1>
          <p className="text-muted-foreground">Membership Engagement Survey reports for the LC, departments and teams.</p>
        </div>
        {directory && <MesUpload directory={directory} namedUpload={access.namedUpload} />}
      </header>

      <Card>
        <CardContent className="p-0">
          {imports.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No MES surveys have been imported yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Imported</TableHead>
                  <TableHead>Survey</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {imports.map(({ id, title }) => (
                  <TableRow key={id}>
                    <TableCell className="whitespace-nowrap">{mesImportDate(id)}</TableCell>
                    <TableCell className="font-medium">{title || "MES survey"}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" nativeButton={false} render={<Link href={mesReportPath(id)} prefetch={false} />}>
                        Report
                      </Button>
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
