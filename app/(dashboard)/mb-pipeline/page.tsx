import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { loadPipeline } from "@/lib/mb-pipeline/store";
import { PipelineDashboard } from "./pipeline-dashboard";

export default async function MbPipelinePage({ searchParams }: { searchParams: Promise<{ upload?: string }> }) {
  const user = await getCurrentUser();
  if (!user?.is_active || !isOrgManager(user)) notFound();
  const { data } = await loadPipeline();
  const { upload } = await searchParams;
  const selected = upload ? data.imports.find((item) => item.id === upload) : data.imports[0];
  if (upload && !selected) redirect("/mb-pipeline");
  const uploads = data.imports.map(({ id, title, members }) => ({ id, title, count: members.length }));
  return <PipelineDashboard key={selected?.id ?? "empty"} data={selected} uploads={uploads} />;
}
