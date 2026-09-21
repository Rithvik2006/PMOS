import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { BackLink } from "@/components/shared/back-link";
import { CreateTemplateDialog, EditTemplateDialog, DeleteTemplateButton } from "./template-dialogs";

const PDP_TRIBE_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

export default async function PdpCertificateTemplatesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!PDP_TRIBE_MANAGER_ROLES.includes(user.role)) redirect("/pdp-tribes/console");

  const supabase = await createClient();
  const { data: templates } = await supabase.from("pdp_certificate_templates").select("*").order("title");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <BackLink href="/pdp-tribes/console" label="Back to PDP Tribes" />
          <h1 className="text-2xl font-semibold tracking-tight">Certificate Templates</h1>
          <p className="text-muted-foreground">
            The default template is used whenever a subcategory doesn&apos;t pick its own. With no templates at
            all, a plain fallback certificate is generated instead.
          </p>
        </div>
        <CreateTemplateDialog />
      </div>

      <Card>
        <CardContent className="p-0">
          {!templates || templates.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">
              No templates yet — certificates use the plain fallback design until one is added.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Preview</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Default</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {templates.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={t.background_image_url} alt={t.title} className="h-16 w-auto rounded border object-cover" />
                    </TableCell>
                    <TableCell className="font-medium">{t.title}</TableCell>
                    <TableCell>{t.is_default && <Badge variant="success">Default</Badge>}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <EditTemplateDialog template={t} />
                        <DeleteTemplateButton id={t.id} title={t.title} />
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
