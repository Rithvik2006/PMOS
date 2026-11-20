"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FileLink } from "@/components/shared/file-link";
import { uploadApplicationFile, getApplicationFileUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";
import type { Tables } from "@/lib/types/database.types";

export function QuestionRenderer({
  question,
  value,
  onChange,
  applicationId,
  userId,
  readOnly = false,
  uploadFile,
  resolveFileUrl = getApplicationFileUrl,
}: {
  question: Tables<"application_questions">;
  value: unknown;
  onChange?: (value: unknown) => void;
  applicationId: string;
  userId: string;
  readOnly?: boolean;
  // For the shared-link form, where there’s no signed-in user.
  uploadFile?: (questionId: string, file: File) => Promise<string>;
  resolveFileUrl?: (path: string) => Promise<{ url: string | null; error: string | null }>;
}) {
  const options = Array.isArray(question.options) ? (question.options as string[]) : [];
  const ratingMax =
    question.question_type === "rating" && question.options && typeof question.options === "object"
      ? ((question.options as { max?: number }).max ?? 5)
      : 5;
  const [isUploading, setIsUploading] = useState(false);

  function change(v: unknown) {
    if (readOnly || !onChange) return;
    onChange(v);
  }

  async function handleFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    setIsUploading(true);
    const uploaded: string[] = [];
    let failures = 0;
    for (const file of files) {
      try {
        uploaded.push(
          uploadFile
            ? await uploadFile(question.id, file)
            : await uploadApplicationFile(applicationId, question.id, userId, file),
        );
      } catch {
        failures += 1;
      }
    }
    setIsUploading(false);
    if (uploaded.length > 0) {
      const existing = Array.isArray(value) ? (value as string[]) : [];
      change([...existing, ...uploaded]);
      toast.success(`${uploaded.length} file${uploaded.length === 1 ? "" : "s"} uploaded`);
    }
    if (failures > 0) toast.error(`Failed to upload ${failures} file${failures === 1 ? "" : "s"}`);
  }

  function removeFile(path: string) {
    const existing = Array.isArray(value) ? (value as string[]) : [];
    change(existing.filter((p) => p !== path));
  }

  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-2 text-sm font-medium">
        {question.question_text}
        {question.is_required && !readOnly && <span className="text-destructive"> *</span>}
      </label>
      {question.help_text && <p className="text-muted-foreground text-xs">{question.help_text}</p>}

      {readOnly ? (
        <ReadOnlyAnswer questionType={question.question_type} value={value} />
      ) : (
        <>
          {question.question_type === "short_answer" && (
            <Input value={(value as string) ?? ""} onChange={(e) => change(e.target.value)} />
          )}
          {question.question_type === "long_answer" && (
            <Textarea value={(value as string) ?? ""} onChange={(e) => change(e.target.value)} />
          )}
          {question.question_type === "date" && (
            <Input type="date" value={(value as string) ?? ""} onChange={(e) => change(e.target.value)} />
          )}
          {(question.question_type === "single_choice" || question.question_type === "dropdown") && (
            <Select value={(value as string) ?? undefined} onValueChange={(v) => change(v ?? undefined)}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select an option">{(v: string | null) => v ?? "Select an option"}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {options.map((opt) => (
                  <SelectItem key={opt} value={opt}>
                    {opt}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {question.question_type === "multiple_select" && (
            <div className="space-y-1">
              {options.map((opt) => {
                const selected = Array.isArray(value) ? (value as string[]) : [];
                const checked = selected.includes(opt);
                return (
                  <label key={opt} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(v) => {
                        if (v) change([...selected, opt]);
                        else change(selected.filter((s) => s !== opt));
                      }}
                    />
                    {opt}
                  </label>
                );
              })}
            </div>
          )}
          {question.question_type === "rating" && (
            <div className="flex gap-1.5">
              {Array.from({ length: ratingMax }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => change(n)}
                  className={cn(
                    "flex size-8 items-center justify-center rounded-md border text-sm",
                    value === n ? "bg-primary text-primary-foreground border-primary" : "hover:bg-accent",
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          )}
          {question.question_type === "file_upload" && (
            <div className="space-y-1.5">
              <Input type="file" multiple onChange={handleFiles} disabled={isUploading} />
              {isUploading && <p className="text-muted-foreground text-xs">Uploading…</p>}
              {Array.isArray(value) && value.length > 0 && (
                <ul className="space-y-1">
                  {(value as string[]).map((path) => (
                    <li key={path} className="flex items-center justify-between gap-2 text-xs">
                      <FileLink path={path} label={path.split("/").pop() ?? path} resolveUrl={resolveFileUrl} />
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => removeFile(path)}
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ReadOnlyAnswer({
  questionType,
  value,
}: {
  questionType: Tables<"application_questions">["question_type"];
  value: unknown;
}) {
  if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) {
    return <span className="text-muted-foreground text-sm">—</span>;
  }
  if (questionType === "file_upload" && Array.isArray(value)) {
    return (
      <ul className="space-y-1">
        {(value as string[]).map((path) => (
          <li key={path}>
            <FileLink path={path} label={path.split("/").pop() ?? path} resolveUrl={getApplicationFileUrl} />
          </li>
        ))}
      </ul>
    );
  }
  if (questionType === "multiple_select" && Array.isArray(value)) {
    return (
      <div className="flex flex-wrap gap-1">
        {(value as string[]).map((v) => (
          <Badge key={v} variant="outline">
            {v}
          </Badge>
        ))}
      </div>
    );
  }
  if (questionType === "rating") {
    return <span className="text-sm">{String(value)}</span>;
  }
  return <p className="text-sm whitespace-pre-wrap">{String(value)}</p>;
}
