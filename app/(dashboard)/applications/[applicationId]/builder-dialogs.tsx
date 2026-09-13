"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  applicationSectionFormSchema,
  type ApplicationSectionFormValues,
  applicationQuestionFormSchema,
  type ApplicationQuestionFormValues,
  APPLICATION_QUESTION_TYPES,
  APPLICATION_QUESTION_TYPE_LABELS,
  QUESTION_TYPES_WITH_OPTIONS,
  QUESTION_TYPES_WITH_BRANCHING,
  BRANCH_NEXT,
  BRANCH_SUBMIT,
} from "@/lib/validation/applications";
import { addSection, updateSection, removeSection, addQuestion, updateQuestion, removeQuestion } from "@/lib/actions/applications";
import type { Tables } from "@/lib/types/database.types";

export function SectionDialog({
  applicationId,
  nextOrder,
  section,
  otherSections,
  trigger,
}: {
  applicationId: string;
  nextOrder: number;
  section?: Tables<"application_sections">;
  otherSections: { id: string; title: string }[];
  trigger: React.ReactElement;
}) {
  const isEditing = !!section;
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<ApplicationSectionFormValues>({
    resolver: zodResolver(applicationSectionFormSchema),
    defaultValues: {
      application_id: applicationId,
      title: section?.title ?? "",
      description: section?.description ?? "",
      section_order: section?.section_order ?? nextOrder,
      default_next: section?.default_next ?? null,
    },
  });

  async function onSubmit(values: ApplicationSectionFormValues) {
    try {
      if (section) {
        await updateSection(section.id, values);
        toast.success("Section updated");
      } else {
        await addSection(values);
        toast.success("Section added");
        form.reset({
          application_id: applicationId,
          title: "",
          description: "",
          section_order: nextOrder + 1,
          default_next: null,
        });
      }
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save section");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit section" : "Add section"}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Section title</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description (optional)</FormLabel>
                  <FormControl>
                    <Textarea {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="default_next"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>After this section (when no answer redirects elsewhere)</FormLabel>
                  <Select value={field.value ?? BRANCH_NEXT} onValueChange={(v) => field.onChange(v === BRANCH_NEXT ? null : v)}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue>
                          {(v: string | null) =>
                            !v || v === BRANCH_NEXT
                              ? "Continue to next section"
                              : v === BRANCH_SUBMIT
                                ? "Submit form"
                                : (otherSections.find((s) => s.id === v)?.title ?? "Continue to next section")
                          }
                        </SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value={BRANCH_NEXT}>Continue to next section</SelectItem>
                      <SelectItem value={BRANCH_SUBMIT}>Submit form</SelectItem>
                      {otherSections.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          Go to &quot;{s.title}&quot;
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Saving..." : isEditing ? "Save changes" : "Add"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function RemoveSectionButton({ id, applicationId }: { id: string; applicationId: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    if (!window.confirm("Remove this section and all its questions?")) return;
    setIsPending(true);
    try {
      await removeSection(id, applicationId);
      toast.success("Section removed");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove section");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={handleClick} disabled={isPending}>
      Remove section
    </Button>
  );
}

export function QuestionDialog({
  applicationId,
  sectionId,
  nextOrder,
  sections,
  question,
  trigger,
}: {
  applicationId: string;
  sectionId: string;
  nextOrder: number;
  sections: { id: string; title: string }[];
  question?: Tables<"application_questions">;
  trigger: React.ReactElement;
}) {
  const isEditing = !!question;
  const [open, setOpen] = useState(false);
  const [optionsText, setOptionsText] = useState(
    question?.options && Array.isArray(question.options) ? (question.options as string[]).join("\n") : "",
  );
  const [ratingMax, setRatingMax] = useState(
    question?.question_type === "rating" && question.options && typeof question.options === "object"
      ? String((question.options as { max?: number }).max ?? 5)
      : "5",
  );
  const [branching, setBranching] = useState<Record<string, string>>(
    (question?.branching as Record<string, string>) ?? {},
  );
  const router = useRouter();
  const form = useForm<ApplicationQuestionFormValues>({
    resolver: zodResolver(applicationQuestionFormSchema),
    defaultValues: {
      application_id: applicationId,
      section_id: question?.section_id ?? sectionId,
      question_text: question?.question_text ?? "",
      help_text: question?.help_text ?? "",
      question_type: question?.question_type ?? "short_answer",
      options: (question?.options as string[] | null) ?? null,
      is_required: question?.is_required ?? true,
      question_order: question?.question_order ?? nextOrder,
      branching: (question?.branching as Record<string, string> | null) ?? null,
    },
  });
  const questionType = form.watch("question_type");
  const needsOptions = QUESTION_TYPES_WITH_OPTIONS.has(questionType);
  const needsBranching = QUESTION_TYPES_WITH_BRANCHING.has(questionType);
  const optionList = optionsText
    .split("\n")
    .map((o) => o.trim())
    .filter(Boolean);

  async function onSubmit(values: ApplicationQuestionFormValues) {
    try {
      const options =
        questionType === "rating"
          ? { max: Number(ratingMax) || 5 }
          : needsOptions
            ? optionList
            : null;
      const branchingPayload = needsBranching && Object.keys(branching).length > 0 ? branching : null;
      if (question) {
        await updateQuestion({ ...values, options, branching: branchingPayload, id: question.id });
        toast.success("Question updated");
      } else {
        await addQuestion({ ...values, options, branching: branchingPayload });
        toast.success("Question added");
        form.reset({ ...values, question_text: "", question_order: nextOrder + 1 });
        setOptionsText("");
        setBranching({});
      }
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save question");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit question" : "Add question"}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="question_text"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Question</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="help_text"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Help text (optional)</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {sections.length > 1 && (
              <FormField
                control={form.control}
                name="section_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Section</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue>
                            {() => sections.find((s) => s.id === field.value)?.title ?? "Select"}
                          </SelectValue>
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {sections.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <FormField
              control={form.control}
              name="question_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Answer type</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue>
                          {(value: string | null) =>
                            APPLICATION_QUESTION_TYPE_LABELS[value as keyof typeof APPLICATION_QUESTION_TYPE_LABELS] ??
                            "Select type"
                          }
                        </SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {APPLICATION_QUESTION_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {APPLICATION_QUESTION_TYPE_LABELS[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            {needsOptions && (
              <FormItem>
                <FormLabel>Options (one per line)</FormLabel>
                <FormControl>
                  <textarea
                    className="border-input flex min-h-20 w-full rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none"
                    value={optionsText}
                    onChange={(e) => setOptionsText(e.target.value)}
                  />
                </FormControl>
              </FormItem>
            )}
            {questionType === "rating" && (
              <FormItem>
                <FormLabel>Max rating (1–10)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min={2}
                    max={10}
                    value={ratingMax}
                    onChange={(e) => setRatingMax(e.target.value)}
                  />
                </FormControl>
              </FormItem>
            )}
            {needsBranching && optionList.length > 0 && (
              <div className="space-y-2">
                <FormLabel>Go to section based on answer (optional)</FormLabel>
                <div className="space-y-2 rounded-md border p-3">
                  {optionList.map((opt) => (
                    <div key={opt} className="flex items-center justify-between gap-2">
                      <span className="text-sm">{opt}</span>
                      <Select
                        value={branching[opt] ?? BRANCH_NEXT}
                        onValueChange={(v) => setBranching((prev) => ({ ...prev, [opt]: v ?? BRANCH_NEXT }))}
                      >
                        <SelectTrigger className="w-48">
                          <SelectValue>
                            {(v: string | null) =>
                              v === BRANCH_SUBMIT
                                ? "Submit form"
                                : v === BRANCH_NEXT || !v
                                  ? "Continue to next section"
                                  : (sections.find((s) => s.id === v)?.title ?? "Continue to next section")
                            }
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={BRANCH_NEXT}>Continue to next section</SelectItem>
                          <SelectItem value={BRANCH_SUBMIT}>Submit form</SelectItem>
                          {sections.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              Go to &quot;{s.title}&quot;
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <FormField
              control={form.control}
              name="is_required"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-2">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(!!v)} />
                  </FormControl>
                  <FormLabel className="!mt-0">Required</FormLabel>
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Saving..." : isEditing ? "Save changes" : "Add"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function RemoveQuestionButton({ id, applicationId }: { id: string; applicationId: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      await removeQuestion(id, applicationId);
      toast.success("Question removed");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={handleClick} disabled={isPending}>
      Remove
    </Button>
  );
}
