"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  createPeerQuestion,
  updatePeerQuestion,
  togglePeerQuestionActive,
  deletePeerQuestion,
  toggleResponsePublic,
  deletePeerResponse,
} from "@/lib/actions/peer-recognition";
import type { PeerQuestionType } from "@/lib/validation/rewards";
import type { Tables } from "@/lib/types/database.types";

const TYPE_LABEL: Record<PeerQuestionType, string> = {
  short_text: "Short text",
  textarea: "Long text",
  choice: "Multiple choice",
};

type QuestionValues = {
  question_text: string;
  helper_text: string;
  question_type: PeerQuestionType;
  is_required: boolean;
  choices: string[];
};

function QuestionForm({
  existing,
  onSubmit,
  submitLabel,
}: {
  existing?: Tables<"peer_questions">;
  onSubmit: (values: QuestionValues) => Promise<void>;
  submitLabel: string;
}) {
  const [text, setText] = useState(existing?.question_text ?? "");
  const [helperText, setHelperText] = useState(existing?.helper_text ?? "");
  const [type, setType] = useState<PeerQuestionType>((existing?.question_type as PeerQuestionType) ?? "textarea");
  const [required, setRequired] = useState(existing?.is_required ?? true);
  const [choices, setChoices] = useState<string[]>(
    existing?.choices && Array.isArray(existing.choices) ? (existing.choices as string[]) : ["", ""],
  );
  const [isPending, setIsPending] = useState(false);

  function updateChoice(i: number, value: string) {
    setChoices((prev) => prev.map((c, idx) => (idx === i ? value : c)));
  }
  function addChoice() {
    setChoices((prev) => [...prev, ""]);
  }
  function removeChoice(i: number) {
    setChoices((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function handleSubmit() {
    if (!text.trim()) {
      toast.error("Enter a question");
      return;
    }
    if (type === "choice" && choices.filter((c) => c.trim()).length < 2) {
      toast.error("Add at least 2 choices");
      return;
    }
    setIsPending(true);
    try {
      await onSubmit({
        question_text: text,
        helper_text: helperText,
        question_type: type,
        is_required: required,
        choices: type === "choice" ? choices.map((c) => c.trim()).filter(Boolean) : [],
      });
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-sm font-medium">Question</label>
        <Input value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <label className="text-sm font-medium">Helper text (optional)</label>
        <Input value={helperText} onChange={(e) => setHelperText(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <label className="text-sm font-medium">Type</label>
        <Select value={type} onValueChange={(v) => v && setType(v as PeerQuestionType)}>
          <SelectTrigger className="w-full">
            <SelectValue>{(value: string | null) => TYPE_LABEL[(value as PeerQuestionType) ?? "textarea"]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="short_text">Short text</SelectItem>
            <SelectItem value="textarea">Long text</SelectItem>
            <SelectItem value="choice">Multiple choice</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {type === "choice" && (
        <div className="space-y-1.5">
          <label className="text-sm font-medium">Choices</label>
          {choices.map((c, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input value={c} onChange={(e) => updateChoice(i, e.target.value)} placeholder={`Choice ${i + 1}`} />
              <Button variant="ghost" size="sm" onClick={() => removeChoice(i)} disabled={choices.length <= 2}>
                Remove
              </Button>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={addChoice}>
            Add choice
          </Button>
        </div>
      )}

      <div className="flex items-center gap-2">
        <Checkbox checked={required} onCheckedChange={(v) => setRequired(!!v)} />
        <label className="text-sm font-medium">Required</label>
      </div>

      <DialogFooter>
        <Button onClick={handleSubmit} disabled={isPending}>
          {isPending ? "Saving..." : submitLabel}
        </Button>
      </DialogFooter>
    </div>
  );
}

export function AddPeerQuestionDialog() {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>Add question</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add peer recognition question</DialogTitle>
        </DialogHeader>
        <QuestionForm
          submitLabel="Add"
          onSubmit={async (values) => {
            try {
              await createPeerQuestion(values);
              toast.success("Question added");
              setOpen(false);
              router.refresh();
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Failed to add question");
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

export function EditPeerQuestionDialog({ question }: { question: Tables<"peer_questions"> }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Edit</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit question</DialogTitle>
        </DialogHeader>
        <QuestionForm
          existing={question}
          submitLabel="Save"
          onSubmit={async (values) => {
            try {
              await updatePeerQuestion(question.id, values);
              toast.success("Question updated");
              setOpen(false);
              router.refresh();
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Failed to update question");
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

export function PeerQuestionActiveSwitch({ id, isActive }: { id: string; isActive: boolean }) {
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  async function handleChange(checked: boolean) {
    setIsPending(true);
    try {
      await togglePeerQuestionActive(id, checked);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    } finally {
      setIsPending(false);
    }
  }

  return <Checkbox checked={isActive} onCheckedChange={(v) => handleChange(!!v)} disabled={isPending} />;
}

export function RemovePeerQuestionButton({ id }: { id: string }) {
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  async function handleRemove() {
    setIsPending(true);
    try {
      await deletePeerQuestion(id);
      toast.success("Question removed");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove question");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={handleRemove} disabled={isPending}>
      Remove
    </Button>
  );
}

export function ResponsePublicSwitch({ id, isPublic }: { id: string; isPublic: boolean }) {
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  async function handleChange(checked: boolean) {
    setIsPending(true);
    try {
      await toggleResponsePublic(id, checked);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    } finally {
      setIsPending(false);
    }
  }

  return <Checkbox checked={isPublic} onCheckedChange={(v) => handleChange(!!v)} disabled={isPending} />;
}

export function RemoveResponseButton({ id }: { id: string }) {
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  async function handleRemove() {
    setIsPending(true);
    try {
      await deletePeerResponse(id);
      toast.success("Response removed");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove response");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={handleRemove} disabled={isPending}>
      Remove
    </Button>
  );
}
