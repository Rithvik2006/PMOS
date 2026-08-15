"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  auditQuestionFormSchema,
  AUDIT_QUESTION_TYPE_LABELS,
  QUESTION_TYPES_WITH_OPTIONS,
  type AuditQuestionFormValues,
} from "@/lib/validation/audit";
import { addAuditQuestion, removeAuditQuestion } from "@/lib/actions/audit";
import type { Tables } from "@/lib/types/database.types";

export function AddAuditQuestionDialog({ cycleId, nextOrder }: { cycleId: string; nextOrder: number }) {
  const [open, setOpen] = useState(false);
  const [optionsText, setOptionsText] = useState("");
  const router = useRouter();
  const form = useForm<AuditQuestionFormValues>({
    resolver: zodResolver(auditQuestionFormSchema),
    defaultValues: {
      audit_cycle_id: cycleId,
      question_text: "",
      question_type: "short_answer",
      options: null,
      is_required: true,
      question_order: nextOrder,
    },
  });
  const questionType = form.watch("question_type");
  const needsOptions = QUESTION_TYPES_WITH_OPTIONS.has(questionType);

  async function onSubmit(values: AuditQuestionFormValues) {
    try {
      const options = needsOptions
        ? optionsText
            .split("\n")
            .map((o) => o.trim())
            .filter(Boolean)
        : null;
      await addAuditQuestion({ ...values, options });
      toast.success("Question added");
      setOpen(false);
      form.reset({ ...values, question_text: "", question_order: nextOrder + 1 });
      setOptionsText("");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add question");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger>
        <Button variant="outline">Add question</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add custom question</DialogTitle>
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
              name="question_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Answer type</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select type">
                          {(value: string | null) =>
                            AUDIT_QUESTION_TYPE_LABELS[value as keyof typeof AUDIT_QUESTION_TYPE_LABELS] ??
                            "Select type"
                          }
                        </SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {Object.entries(AUDIT_QUESTION_TYPE_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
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
                {form.formState.isSubmitting ? "Adding..." : "Add"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function RemoveAuditQuestionButton({
  question,
  cycleId,
}: {
  question: Tables<"audit_questions">;
  cycleId: string;
}) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      await removeAuditQuestion(question.id, cycleId);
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
