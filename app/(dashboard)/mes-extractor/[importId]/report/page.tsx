import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { mesAccess } from "@/lib/mes/access";
import { loadMesImport, mesDirectory } from "@/lib/mes/server";
import { mesImportDate } from "@/lib/mes/links";
import { mesReport, mesScopeRows } from "@/lib/mes/report";
import { COMMENT_QUESTIONS } from "@/lib/mes/comments";
import { orderedMesQuestions } from "@/lib/mes/model";
import { BackLink } from "@/components/shared/back-link";
import { ReportDocBlocks } from "@/components/shared/report-doc-view";
import { buttonVariants } from "@/components/ui/button";
import { ReportFilters } from "../../report-filters";
import { DeleteMes } from "../../delete-mes";
import { MesCommentReview } from "../../mes-comment-review";

export default async function MesReportPage({ params, searchParams }: {
  params: Promise<{ importId: string }>;
  searchParams: Promise<{ scope?: string; names?: string }>;
}) {
  const access = mesAccess(await getCurrentUser());
  if (!access.view) notFound();
  const [{ importId }, { scope = "all", names }] = await Promise.all([params, searchParams]);
  const named = names === "1";
  if (named && !access.namedReport) notFound();

  const data = await loadMesImport(importId);
  if (!data || (named && !data.named)) notFound();
  const directory = await mesDirectory(false);
  const scopeValid = scope === "all" || directory.departments.some((item) => scope === `department:${item.id}`)
    || directory.teams.some((item) => scope === `team:${item.id}`);
  if (!scopeValid) notFound();

  const date = mesImportDate(importId);
  const title = data.title || `MES · ${date}`;
  const doc = mesReport(data.rows, directory, scope, named, false, data.questionOrder);
  const commentRows = named ? mesScopeRows(data.rows, scope) : [];
  const commentGroups = orderedMesQuestions(data.questionOrder)
    .filter(({ key }) => COMMENT_QUESTIONS.some((question) => question.key === key))
    .map(({ key, label }) => ({
    key, label, responses: commentRows.flatMap((row) =>
      row.answers[key] ? [{ name: row.name || "Name unavailable", text: row.answers[key] }] : []),
  })).filter((group) => group.responses.length);
  const url = (format: string) => `/mes-extractor/report?${new URLSearchParams({ id: importId, scope, ...(named && format !== "template-ppt" ? { names: "1" } : {}), format })}`;

  return (
    <div className="max-w-5xl space-y-6">
      <header>
        <BackLink href="/mes-extractor" label="MES Extractor" />
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-muted-foreground text-sm">{doc.subtitle} · {doc.meta}</p>
        {data.title && <p className="text-muted-foreground text-sm">Imported {date}</p>}
      </header>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <ReportFilters importId={importId} scope={scope} named={named} canName={access.namedReport && data.named} directory={directory} />
        <div className="flex flex-wrap gap-2">
          <a className={buttonVariants({ variant: "outline" })} href={url("pdf")}>Download PDF</a>
          <a className={buttonVariants({ variant: "outline" })} href={url("ppt")}>Download PowerPoint</a>
          <a className={buttonVariants({ variant: "outline" })} href={url("template-ppt")}>Download AIESEC Template PowerPoint</a>
          {access.upload && (!data.named || access.namedUpload) && <DeleteMes id={importId} title={title} />}
        </div>
      </div>
      {named && <p className="text-muted-foreground text-sm">The PDF includes individual answers. The PowerPoint includes charts and a respondent list.</p>}
      {commentGroups.length > 0 && <MesCommentReview groups={commentGroups} />}
      <ReportDocBlocks blocks={doc.blocks} />
    </div>
  );
}
