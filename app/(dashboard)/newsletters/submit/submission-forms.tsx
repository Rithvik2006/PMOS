"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileLink } from "@/components/shared/file-link";
import { createNewsletterSubmission } from "@/lib/actions/newsletter-submissions";
import {
  getNewsletterSubmissionFileUrl,
  removeNewsletterSubmissionFile,
  uploadNewsletterSubmissionFile,
} from "@/lib/storage";
import {
  GENERAL_CATEGORIES,
  GENERAL_CATEGORY_LABEL,
  MAX_SUBMISSION_PHOTOS,
  SUBMISSION_TYPE_LABEL,
  departmentDiarySchema,
  generalSubmissionSchema,
  lecSubmissionSchema,
  type SubmissionType,
} from "@/lib/validation/newsletter-submission";
import type { Tables } from "@/lib/types/database.types";

function FieldBlock({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
    </div>
  );
}

function PhotoPicker({
  userId,
  paths,
  onChange,
  max,
  label,
  hint,
}: {
  userId: string;
  paths: string[];
  onChange: (paths: string[]) => void;
  max: number;
  label: string;
  hint?: string;
}) {
  const [uploading, setUploading] = useState(false);

  async function handleFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    const room = max - paths.length;
    if (files.length > room) toast.error(`You can add ${room} more photo${room === 1 ? "" : "s"}.`);
    setUploading(true);
    const added: string[] = [];
    try {
      for (const file of files.slice(0, Math.max(room, 0))) {
        added.push(await uploadNewsletterSubmissionFile(userId, file));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload photo");
    } finally {
      onChange([...paths, ...added]);
      setUploading(false);
    }
  }

  async function handleRemove(path: string) {
    onChange(paths.filter((p) => p !== path));
    try {
      await removeNewsletterSubmissionFile(path);
    } catch {
      // Best-effort cleanup — the photo is already dropped from the form.
    }
  }

  return (
    <FieldBlock label={label} hint={hint}>
      <Input
        type="file"
        accept="image/*"
        multiple
        onChange={handleFiles}
        disabled={uploading || paths.length >= max}
      />
      {uploading && <p className="text-muted-foreground text-xs">Uploading…</p>}
      {paths.length > 0 && (
        <ul className="space-y-1">
          {paths.map((p, i) => (
            <li key={p} className="flex items-center gap-3 text-sm">
              <FileLink path={p} label={`Photo ${i + 1}`} resolveUrl={getNewsletterSubmissionFileUrl} />
              <button
                type="button"
                onClick={() => handleRemove(p)}
                className="text-destructive text-xs hover:underline"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </FieldBlock>
  );
}

function useSubmit(reset: () => void) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  async function submit(values: unknown) {
    setSubmitting(true);
    try {
      await createNewsletterSubmission(values);
      toast.success("Submission sent — thank you!");
      reset();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to submit");
    } finally {
      setSubmitting(false);
    }
  }
  return { submitting, submit };
}

// Client-side pre-check so the user gets the field message as a toast before
// the round trip; the server action re-validates with the same schema.
function firstIssue(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.success ? null : (result.error?.issues[0]?.message ?? "Invalid input");
}

function DepartmentDiaryForm({
  userId,
  departments,
}: {
  userId: string;
  departments: Tables<"departments">[];
}) {
  const empty = {
    department_id: departments.length === 1 ? departments[0].id : "",
    month: "",
    tagline: "",
    highlights: "",
    biggest_wins: "",
    one_word: "",
    photo_paths: [] as string[],
  };
  const [f, setF] = useState(empty);
  const { submitting, submit } = useSubmit(() => setF(empty));

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const values = {
      submission_type: "department_diary" as const,
      department_id: f.department_id,
      issue_month: f.month ? `${f.month}-01` : "",
      tagline: f.tagline,
      highlights: f.highlights,
      biggest_wins: f.biggest_wins,
      one_word: f.one_word,
      photo_paths: f.photo_paths,
    };
    const issue = firstIssue(departmentDiarySchema.safeParse(values));
    if (issue) return void toast.error(issue);
    void submit(values);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {departments.length > 1 && (
        <FieldBlock label="Department">
          <Select value={f.department_id} onValueChange={(v) => v && setF({ ...f, department_id: v })}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select department">
                {(v: string | null) => departments.find((d) => d.id === v)?.name ?? "Select department"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {departments.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FieldBlock>
      )}
      <FieldBlock label="Month this submission is for">
        <Input type="month" value={f.month} onChange={(e) => setF({ ...f, month: e.target.value })} />
      </FieldBlock>
      <FieldBlock label="Tagline" hint="A line that describes your department this month.">
        <Input value={f.tagline} maxLength={200} onChange={(e) => setF({ ...f, tagline: e.target.value })} />
      </FieldBlock>
      <FieldBlock label="What happened this month">
        <Textarea
          rows={5}
          value={f.highlights}
          onChange={(e) => setF({ ...f, highlights: e.target.value })}
        />
      </FieldBlock>
      <FieldBlock label="Biggest wins">
        <Textarea
          rows={3}
          value={f.biggest_wins}
          onChange={(e) => setF({ ...f, biggest_wins: e.target.value })}
        />
      </FieldBlock>
      <FieldBlock label="One word to describe the department this month">
        <Input value={f.one_word} maxLength={40} onChange={(e) => setF({ ...f, one_word: e.target.value })} />
      </FieldBlock>
      <PhotoPicker
        userId={userId}
        paths={f.photo_paths}
        onChange={(photo_paths) => setF({ ...f, photo_paths })}
        max={4}
        label="Department photos"
        hint="2 to 4 photos."
      />
      <Button type="submit" disabled={submitting}>
        {submitting ? "Submitting…" : "Submit Department Diary"}
      </Button>
    </form>
  );
}

function LecForm({ userId }: { userId: string }) {
  const empty = { title: "", body: "", cta: "", photo_paths: [] as string[] };
  const [f, setF] = useState(empty);
  const { submitting, submit } = useSubmit(() => setF(empty));

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const values = { submission_type: "lec" as const, ...f };
    const issue = firstIssue(lecSubmissionSchema.safeParse(values));
    if (issue) return void toast.error(issue);
    void submit(values);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FieldBlock label="Name of the LEC">
        <Input value={f.title} maxLength={150} onChange={(e) => setF({ ...f, title: e.target.value })} />
      </FieldBlock>
      <FieldBlock label="What you want in the newsletter" hint="Write a paragraph, add pictures, or both.">
        <Textarea rows={6} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
      </FieldBlock>
      <PhotoPicker
        userId={userId}
        paths={f.photo_paths}
        onChange={(photo_paths) => setF({ ...f, photo_paths })}
        max={MAX_SUBMISSION_PHOTOS}
        label="Pictures"
      />
      <FieldBlock label="Call to action" hint="What should readers do? e.g. sign up, attend, follow.">
        <Input value={f.cta} maxLength={500} onChange={(e) => setF({ ...f, cta: e.target.value })} />
      </FieldBlock>
      <Button type="submit" disabled={submitting}>
        {submitting ? "Submitting…" : "Submit LEC"}
      </Button>
    </form>
  );
}

function GeneralForm({ userId }: { userId: string }) {
  const empty = { title: "", category: "", body: "", photo_paths: [] as string[] };
  const [f, setF] = useState(empty);
  const { submitting, submit } = useSubmit(() => setF(empty));

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const values = { submission_type: "general" as const, ...f, category: f.category as never };
    const issue = firstIssue(generalSubmissionSchema.safeParse(values));
    if (issue) return void toast.error(issue);
    void submit(values);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FieldBlock label="Title">
        <Input value={f.title} maxLength={150} onChange={(e) => setF({ ...f, title: e.target.value })} />
      </FieldBlock>
      <FieldBlock label="What is it?">
        <Select value={f.category} onValueChange={(v) => v && setF({ ...f, category: v })}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select a category">
              {(v: string | null) =>
                GENERAL_CATEGORY_LABEL[v as keyof typeof GENERAL_CATEGORY_LABEL] ?? "Select a category"
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {GENERAL_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {GENERAL_CATEGORY_LABEL[c]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FieldBlock>
      <FieldBlock label="Your piece" hint="A blog, poem, story, or anything else. Optional if you're sending photos.">
        <Textarea rows={8} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
      </FieldBlock>
      <PhotoPicker
        userId={userId}
        paths={f.photo_paths}
        onChange={(photo_paths) => setF({ ...f, photo_paths })}
        max={MAX_SUBMISSION_PHOTOS}
        label="Photos"
      />
      <Button type="submit" disabled={submitting}>
        {submitting ? "Submitting…" : "Submit"}
      </Button>
    </form>
  );
}

export function SubmissionForms({
  userId,
  allowed,
  departments,
}: {
  userId: string;
  allowed: SubmissionType[];
  departments: Tables<"departments">[];
}) {
  return (
    <Card>
      <CardContent>
        <Tabs defaultValue={allowed[0]}>
          <TabsList>
            {allowed.map((t) => (
              <TabsTrigger key={t} value={t}>
                {SUBMISSION_TYPE_LABEL[t]}
              </TabsTrigger>
            ))}
          </TabsList>
          {allowed.includes("department_diary") && (
            <TabsContent value="department_diary" className="pt-4">
              <DepartmentDiaryForm userId={userId} departments={departments} />
            </TabsContent>
          )}
          {allowed.includes("lec") && (
            <TabsContent value="lec" className="pt-4">
              <LecForm userId={userId} />
            </TabsContent>
          )}
          <TabsContent value="general" className="pt-4">
            <GeneralForm userId={userId} />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
