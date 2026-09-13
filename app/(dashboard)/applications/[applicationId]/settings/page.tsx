import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { isOrgManager } from "@/lib/auth/guards";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApplicationSettingsForm } from "./settings-form";

export default async function ApplicationSettingsPage({
  params,
}: {
  params: Promise<{ applicationId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isOrgManager(user)) redirect("/applications");

  const { applicationId } = await params;
  const supabase = await createClient();
  const { data: application } = await supabase.from("applications").select("*").eq("id", applicationId).single();
  if (!application) notFound();

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/applications" />}>
          <ArrowLeft className="size-4" />
          Back to Applications
        </Button>
      </div>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{application.title}</h1>
        <p className="text-muted-foreground">Settings</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Application settings</CardTitle>
        </CardHeader>
        <CardContent>
          <ApplicationSettingsForm application={application} />
        </CardContent>
      </Card>
    </div>
  );
}
