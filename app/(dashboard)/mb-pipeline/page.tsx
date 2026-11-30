import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { loadPipeline } from "@/lib/mb-pipeline/store";
import { PipelineDashboard } from "./pipeline-dashboard";

export default async function MbPipelinePage() {
  const user = await getCurrentUser();
  if (!user?.is_active || !isOrgManager(user)) notFound();
  const { data } = await loadPipeline();
  return <PipelineDashboard data={data} />;
}
