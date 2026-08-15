import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MbIdentityForm } from "./mb-identity-form";

export default async function MbIdentityPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const canEdit =
    user.role === "administrator" ||
    user.role === "pm_manager" ||
    user.role === "lcp" ||
    user.role === "vice_president";

  const supabase = await createClient();
  const { data: existing } = await supabase.from("mb_identity").select("*").maybeSingle();

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">MB Identity</h1>
        <p className="text-muted-foreground">
          The Management Body — every Senior Manager in this LC, together.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>MB Profile</CardTitle>
        </CardHeader>
        <CardContent>
          <MbIdentityForm existing={existing} canEdit={canEdit} />
        </CardContent>
      </Card>
    </div>
  );
}
