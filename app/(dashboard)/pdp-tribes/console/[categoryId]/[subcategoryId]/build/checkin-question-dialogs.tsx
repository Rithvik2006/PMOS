"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { pdpCheckinQuestionFormSchema, type PdpCheckinQuestionFormValues } from "@/lib/validation/pdp-tribes";
import { addPdpCheckinQuestion, updatePdpCheckinQuestion, removePdpCheckinQuestion } from "@/lib/actions/pdp-tribes";
import type { Tables } from "@/lib/types/database.types";

function Fields({ form }: { form: ReturnType<typeof useForm<PdpCheckinQuestionFormValues>> }) {
  return (
    <>
      <FormField
        control={form.control}
        name="question_text"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Question</FormLabel>
            <FormControl>
              <Input placeholder="e.g. What did you work on this week?" {...field} />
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
              <Textarea rows={2} {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}

export function AddCheckinQuestionDialog({ subcategoryId }: { subcategoryId: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<PdpCheckinQuestionFormValues>({
    resolver: zodResolver(pdpCheckinQuestionFormSchema),
    defaultValues: { subcategory_id: subcategoryId, question_text: "", help_text: "" },
  });

  async function onSubmit(values: PdpCheckinQuestionFormValues) {
    try {
      await addPdpCheckinQuestion(values);
      toast.success("Question added");
      setOpen(false);
      form.reset({ subcategory_id: subcategoryId, question_text: "", help_text: "" });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add question");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>Add check-in question</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add check-in question</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <Fields form={form} />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Adding..." : "Add question"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function EditCheckinQuestionDialog({ question }: { question: Tables<"pdp_checkin_questions"> }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<PdpCheckinQuestionFormValues>({
    resolver: zodResolver(pdpCheckinQuestionFormSchema),
    defaultValues: {
      subcategory_id: question.subcategory_id,
      question_text: question.question_text,
      help_text: question.help_text ?? "",
    },
  });

  async function onSubmit(values: PdpCheckinQuestionFormValues) {
    try {
      await updatePdpCheckinQuestion(question.id, values);
      toast.success("Question updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update question");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Edit</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit check-in question</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <Fields form={form} />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteCheckinQuestionButton({ id, subcategoryId }: { id: string; subcategoryId: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleDelete() {
    if (!window.confirm("Delete this check-in question?")) return;
    setIsPending(true);
    try {
      await removePdpCheckinQuestion(id, subcategoryId);
      toast.success("Question deleted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete question");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="destructive" size="sm" onClick={handleDelete} disabled={isPending}>
      Delete
    </Button>
  );
}
