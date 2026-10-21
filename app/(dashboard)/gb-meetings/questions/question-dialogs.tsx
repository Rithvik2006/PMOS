"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  createGbQuestion,
  deleteGbQuestion,
  moveGbQuestion,
  setGbQuestionActive,
  updateGbQuestion,
} from "@/lib/actions/gb-meetings";
import { GBM_ANSWER_TYPES, GBM_ANSWER_TYPE_LABELS, type GbmAnswerType } from "@/lib/validation/gb-meetings";
import type { Tables } from "@/lib/types/database.types";

export function QuestionDialog({
  sections,
  question,
}: {
  sections: string[];
  question?: Tables<"gbm_questions">;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState(question?.section ?? "");
  const [text, setText] = useState(question?.question_text ?? "");
  const [type, setType] = useState<GbmAnswerType>((question?.answer_type as GbmAnswerType) ?? "rating_1_10");
  const [flagNo, setFlagNo] = useState(question?.flag_no ?? true);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSave() {
    setIsSaving(true);
    try {
      const values = { section, question_text: text, answer_type: type, flag_no: type === "yes_no" ? flagNo : false };
      if (question) await updateGbQuestion(question.id, values);
      else await createGbQuestion(values);
      toast.success(question ? "Question updated" : "Question added");
      setOpen(false);
      if (!question) {
        setText("");
      }
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save question");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={question ? <Button variant="ghost" size="icon" aria-label="Edit question" /> : <Button />}
      >
        {question ? <Pencil className="size-4" /> : "Add question"}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{question ? "Edit question" : "Add question"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="gbmq-section">Section</Label>
            <Input
              id="gbmq-section"
              list="gbmq-sections"
              value={section}
              maxLength={120}
              placeholder="e.g. Meetings Quality"
              onChange={(e) => setSection(e.target.value)}
            />
            <datalist id="gbmq-sections">
              {sections.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          <div className="space-y-2">
            <Label htmlFor="gbmq-text">Question</Label>
            <Textarea id="gbmq-text" value={text} maxLength={1000} rows={3} onChange={(e) => setText(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Answer type</Label>
            <Select value={type} onValueChange={(v) => v && setType(v as GbmAnswerType)}>
              <SelectTrigger className="w-full">
                <SelectValue>{(v: string | null) => GBM_ANSWER_TYPE_LABELS[(v ?? "rating_1_10") as GbmAnswerType]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {GBM_ANSWER_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {GBM_ANSWER_TYPE_LABELS[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-muted-foreground text-xs">Every answer also has a remarks box.</p>
          </div>
          {type === "yes_no" && (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={flagNo} onCheckedChange={(v) => setFlagNo(v === true)} />
              Flag &quot;No&quot; answers for follow-up in the report
            </label>
          )}
        </div>
        <DialogFooter>
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function QuestionRowActions({
  question,
  sections,
  isFirst,
  isLast,
}: {
  question: Tables<"gbm_questions">;
  sections: string[];
  isFirst: boolean;
  isLast: boolean;
}) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function run(action: () => Promise<unknown>, success?: string) {
    setIsPending(true);
    try {
      await action();
      if (success) toast.success(success);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="flex items-center gap-0.5">
      <Button variant="ghost" size="icon" aria-label="Move up" disabled={isFirst || isPending} onClick={() => run(() => moveGbQuestion(question.id, "up"))}>
        <ArrowUp className="size-4" />
      </Button>
      <Button variant="ghost" size="icon" aria-label="Move down" disabled={isLast || isPending} onClick={() => run(() => moveGbQuestion(question.id, "down"))}>
        <ArrowDown className="size-4" />
      </Button>
      <QuestionDialog sections={sections} question={question} />
      <Button
        variant="ghost"
        size="icon"
        aria-label={question.is_active ? "Hide from new meetings" : "Use in new meetings"}
        title={question.is_active ? "Hide from new meetings" : "Use in new meetings"}
        disabled={isPending}
        onClick={() =>
          run(() => setGbQuestionActive(question.id, !question.is_active), question.is_active ? "Question hidden" : "Question restored")
        }
      >
        {question.is_active ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Delete question"
        disabled={isPending}
        onClick={() => {
          if (!window.confirm("Delete this question from the bank? Past meetings keep their own copy.")) return;
          run(() => deleteGbQuestion(question.id), "Question deleted");
        }}
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}
