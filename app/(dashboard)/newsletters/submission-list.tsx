"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FileLink } from "@/components/shared/file-link";
import { deleteNewsletterSubmission } from "@/lib/actions/newsletter-submissions";
import { getNewsletterSubmissionFileUrl } from "@/lib/storage";
import {
  GENERAL_CATEGORY_LABEL,
  SUBMISSION_TYPE_LABEL,
  type SubmissionType,
} from "@/lib/validation/newsletter-submission";
import type { Tables } from "@/lib/types/database.types";

export type SubmissionRow = Tables<"newsletter_submissions"> & {
  department?: { name: string } | null;
  author?: { full_name: string } | null;
};

function formatMonth(issueMonth: string) {
  return new Date(`${issueMonth}T00:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function Field({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div>
      <p className="text-muted-foreground text-xs font-medium uppercase">{label}</p>
      <p className="text-sm whitespace-pre-wrap">{value}</p>
    </div>
  );
}

function DeleteButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function handleDelete() {
    if (!window.confirm(`Delete "${title}"? This can't be undone.`)) return;
    setPending(true);
    try {
      await deleteNewsletterSubmission(id);
      toast.success("Submission deleted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete submission");
    } finally {
      setPending(false);
    }
  }
  return (
    <Button variant="destructive" size="sm" onClick={handleDelete} disabled={pending}>
      Delete
    </Button>
  );
}

export function SubmissionList({
  submissions,
  showAuthor = false,
  canDeleteAll = false,
  currentUserId,
}: {
  submissions: SubmissionRow[];
  showAuthor?: boolean;
  canDeleteAll?: boolean;
  currentUserId?: string;
}) {
  if (submissions.length === 0) {
    return <p className="text-muted-foreground text-sm">Nothing submitted yet.</p>;
  }
  return (
    <div className="space-y-4">
      {submissions.map((s) => {
        const type = s.submission_type as SubmissionType;
        const title =
          type === "department_diary"
            ? `${s.department?.name ?? "Department"} — ${s.issue_month ? formatMonth(s.issue_month) : ""}`
            : (s.title ?? "Untitled");
        const mayDelete = canDeleteAll || s.created_by === currentUserId;
        return (
          <div key={s.id} className="space-y-3 rounded-lg border p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{SUBMISSION_TYPE_LABEL[type]}</Badge>
                  {type === "general" && s.category && (
                    <Badge variant="outline">
                      {GENERAL_CATEGORY_LABEL[s.category as keyof typeof GENERAL_CATEGORY_LABEL] ?? s.category}
                    </Badge>
                  )}
                </div>
                <p className="font-medium">{title}</p>
                <p className="text-muted-foreground text-xs">
                  {showAuthor && s.author?.full_name ? `${s.author.full_name} · ` : ""}
                  {new Date(s.created_at).toLocaleDateString("en-US", { dateStyle: "medium" })}
                </p>
              </div>
              {mayDelete && <DeleteButton id={s.id} title={title} />}
            </div>

            {type === "department_diary" && (
              <div className="space-y-2">
                <Field label="Tagline" value={s.tagline} />
                <Field label="One word" value={s.one_word} />
                <Field label="What happened" value={s.highlights} />
                <Field label="Biggest wins" value={s.biggest_wins} />
              </div>
            )}
            {type === "lec" && (
              <div className="space-y-2">
                <Field label="Content" value={s.body} />
                <Field label="Call to action" value={s.cta} />
              </div>
            )}
            {type === "general" && <Field label="Content" value={s.body} />}

            {s.photo_paths.length > 0 && (
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {s.photo_paths.map((p, i) => (
                  <FileLink key={p} path={p} label={`Photo ${i + 1}`} resolveUrl={getNewsletterSubmissionFileUrl} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
