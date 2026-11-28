import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { mesAccess } from "@/lib/mes/access";
import { loadMesImport, mesDirectory, mesImports } from "@/lib/mes/server";
import { mesReport, mesScopeRows } from "@/lib/mes/report";
import { COMMENT_QUESTIONS } from "@/lib/mes/comments";
import { ReportDocView } from "@/components/shared/report-doc-view";
import { buttonVariants } from "@/components/ui/button";
import { formatIST } from "@/lib/date";
import { MesUpload } from "./mes-upload";
import { ReportFilters } from "./report-filters";
import { DeleteMes } from "./delete-mes";
import { MesCommentReview } from "./mes-comment-review";

export default async function MesExtractorPage({ searchParams }: {
  searchParams: Promise<{ id?: string; scope?: string; names?: string }>;
}) {
  const access = mesAccess(await getCurrentUser());
  if (!access.view) notFound();
  const [{ id, scope = "all", names }, imports, directory] = await Promise.all([
    searchParams, mesImports(), mesDirectory(false),
  ]);
  const current = id ?? imports[0]?.id ?? "";
  const named = names === "1";
  if (named && !access.namedReport) notFound();
  const scopeValid = scope === "all" || directory.departments.some((item) => scope === `department:${item.id}`)
    || directory.teams.some((item) => scope === `team:${item.id}`);
  if (!scopeValid) notFound();
  const data = current ? await loadMesImport(current) : null;
  if (id && !data) notFound();
  if (named && !data?.named) notFound();
  const labelOf = (key: string, title?: string | null) => title || `MES · ${formatIST(new Date(Number(key.slice(0, 13))).toISOString())}`;
  const title = current && data ? labelOf(current, data.title) : "";
  const commentRows = named && data ? mesScopeRows(data.rows, scope) : [];
  const commentGroups = COMMENT_QUESTIONS.map(({ key, label }) => ({
    key, label, responses: commentRows.flatMap((row) =>
      row.answers[key] ? [{ name: row.name || "Name unavailable", text: row.answers[key] }] : []),
  })).filter((group) => group.responses.length);
  const url = (format: string) => `/mes-extractor/report?${new URLSearchParams({ id: current, scope, ...(named ? { names: "1" } : {}), format })}`;

  return <div className="mx-auto max-w-5xl space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">MES Extractor</h1>
        <p className="text-muted-foreground">Membership Engagement Survey reports for the LC, departments and teams.</p>
      </div>
      {access.upload && <MesUpload directory={access.namedUpload ? await mesDirectory(true) : directory} namedUpload={access.namedUpload} />}
    </header>
    {data ? <>
      <ReportFilters imports={imports.map(({id, title}) => ({ id, label: labelOf(id, title) }))}
        current={current} scope={scope} named={named} canName={access.namedReport && data.named} directory={directory} />
      <div className="flex flex-wrap gap-2">
        <a className={buttonVariants({ variant: "outline" })} href={url("pdf")}>Download PDF</a>
        <a className={buttonVariants({ variant: "outline" })} href={url("ppt")}>Download PowerPoint</a>
        {access.upload && (!data.named || access.namedUpload) && <DeleteMes id={current} title={title} />}
      </div>
      {named && <p className="text-muted-foreground text-sm">The PDF includes individual answers. The PowerPoint includes charts and a respondent list.</p>}
      {commentGroups.length > 0 && <MesCommentReview groups={commentGroups} />}
      <ReportDocView doc={{ ...mesReport(data.rows, directory, scope, named, false), title }} />
    </> : <p className="text-muted-foreground text-sm">No MES survey has been imported yet.</p>}
  </div>;
}
