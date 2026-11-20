import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadPublicApplication } from "@/lib/applications/public";
import { getPublicApplicationFileUrl } from "@/lib/actions/application-public";
import { Card, CardContent } from "@/components/ui/card";
import { ApplicationResources } from "@/app/(dashboard)/applications/application-resources";
import { formatIST } from "@/lib/date";
import type { Tables } from "@/lib/types/database.types";
import { PublicFillForm } from "./public-fill-form";

export const dynamic = "force-dynamic";

// An Internal Roles form opened through its shared link: anyone with the
// link can fill it, no TEA login needed. A link that's switched off,
// replaced, or never existed is a plain 404.
export default async function PublicApplicationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const loaded = await loadPublicApplication(token);
  if (!loaded) notFound();
  const { application, state } = loaded;

  const admin = createAdminClient();
  const [{ data: sections }, { data: questions }, { data: resources }] = await Promise.all([
    admin
      .from("application_sections")
      .select("*")
      .eq("application_id", application.id)
      .order("section_order", { ascending: true }),
    admin
      .from("application_questions")
      .select("*")
      .eq("application_id", application.id)
      .order("question_order", { ascending: true }),
    admin.from("application_resources").select("*").eq("application_id", application.id).order("created_at"),
  ]);
  const questionsBySection: Record<string, Tables<"application_questions">[]> = {};
  for (const q of questions ?? []) {
    questionsBySection[q.section_id] = [...(questionsBySection[q.section_id] ?? []), q];
  }

  return (
    <div className="space-y-6">
      {application.header_image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={application.header_image_url} alt="" className="aspect-[4/1] w-full rounded-lg border object-cover" />
      )}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{application.title}</h1>
        {application.description && <p className="text-muted-foreground whitespace-pre-wrap">{application.description}</p>}
        <p className="text-muted-foreground text-sm">
          {formatIST(application.start_at)} — {formatIST(application.end_at)}
        </p>
      </div>
      {state === "open" && (
        <ApplicationResources
          applicationId={application.id}
          resources={resources ?? []}
          canManage={false}
          resolveUrl={getPublicApplicationFileUrl.bind(null, token)}
        />
      )}
      {state === "open" ? (
        <PublicFillForm
          token={token}
          applicationId={application.id}
          sections={sections ?? []}
          questionsBySection={questionsBySection}
        />
      ) : (
        <Card>
          <CardContent className="text-muted-foreground p-6 text-sm">
            {state === "not_published"
              ? "This form isn't open yet."
              : state === "not_yet_open"
                ? `This form opens at ${formatIST(application.start_at)}.`
                : `This form closed at ${formatIST(application.end_at)}.`}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
