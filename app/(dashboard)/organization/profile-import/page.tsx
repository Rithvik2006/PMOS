import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { BackLink } from "@/components/shared/back-link";
import { ProfileImporter } from "./profile-importer";

// Org managers fill in profiles from the LC HR sheet: upload, check how
// columns map, review who matched and decide the unclear cases, then apply.
// Only people who haven't filled in their own profile are updated.
export default async function ProfileImportPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isOrgManager(user)) redirect("/dashboard");

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <BackLink href="/organization/junior-managers" label="Back to JM Profiles" />
        <h1 className="text-2xl font-semibold tracking-tight">Import profiles from a sheet</h1>
        <p className="text-muted-foreground">
          Fills in the profiles of Junior Managers, Senior Managers and VPs from the LC HR sheet. Anyone who has already
          filled in their own profile is left as it is. Nothing is saved until you review the matches and apply.
        </p>
      </div>
      <ProfileImporter />
    </div>
  );
}
