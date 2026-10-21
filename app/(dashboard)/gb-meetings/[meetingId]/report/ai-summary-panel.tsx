"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { generateGbAiSummary } from "@/lib/actions/gb-meetings";

type Summary = {
  overall: { summary: string; themes: string[]; concerns: string[]; suggested_actions: string[] };
  sections: { section: string; summary: string }[];
  teams: { team: string; summary: string }[];
};

function List({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">{title}</p>
      <ul className="list-disc space-y-0.5 pl-5 text-sm">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export function AiSummaryPanel({
  meetingId,
  summary,
  generatedAt,
  stale,
  hasInput,
}: {
  meetingId: string;
  summary: Summary | null;
  generatedAt: string | null;
  stale: boolean;
  hasInput: boolean;
}) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleGenerate() {
    setIsPending(true);
    try {
      await generateGbAiSummary(meetingId);
      toast.success("Summary generated");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't generate the summary");
    } finally {
      setIsPending(false);
    }
  }

  const button = (
    <Button size="sm" variant={summary ? "outline" : "default"} onClick={handleGenerate} disabled={isPending || !hasInput}>
      {isPending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
      {isPending ? "Summarising… (up to a minute)" : summary ? "Regenerate" : "Generate AI summary"}
    </Button>
  );

  return (
    <Card className="break-inside-avoid">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="text-primary size-4" /> AI summary of remarks
          </CardTitle>
          <p className="text-muted-foreground text-xs">
            Written by Claude from the remarks and text answers. Member names are never sent, so it&apos;s the same in
            both reports. Check it against the answers below before acting on it.
            {generatedAt && ` Generated ${new Date(generatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}.`}
          </p>
        </div>
        <div className="print:hidden">{button}</div>
      </CardHeader>
      <CardContent className="space-y-5">
        {!hasInput && !summary && (
          <p className="text-muted-foreground text-sm">Add remarks or text answers to the responses to get a summary.</p>
        )}
        {hasInput && !summary && (
          <p className="text-muted-foreground text-sm">No summary yet. Generate one once the remarks are in.</p>
        )}
        {stale && summary && (
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs print:hidden">
            Answers have changed since this summary was generated. Regenerate to include them.
          </p>
        )}
        {summary && (
          <>
            <div className="space-y-3">
              <p className="text-sm font-medium">Overall</p>
              <p className="text-sm whitespace-pre-wrap">{summary.overall.summary}</p>
              <List title="Themes" items={summary.overall.themes} />
              <List title="Concerns" items={summary.overall.concerns} />
              <List title="Suggested actions" items={summary.overall.suggested_actions} />
            </div>
            {summary.sections.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">By section</p>
                {summary.sections.map((s) => (
                  <div key={s.section} className="border-l-2 pl-3">
                    <p className="text-muted-foreground text-xs uppercase tracking-wide">{s.section}</p>
                    <p className="text-sm">{s.summary}</p>
                  </div>
                ))}
              </div>
            )}
            {summary.teams.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">By team</p>
                {summary.teams.map((t) => (
                  <div key={t.team} className="border-l-2 pl-3">
                    <p className="text-muted-foreground text-xs uppercase tracking-wide">{t.team}</p>
                    <p className="text-sm">{t.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
