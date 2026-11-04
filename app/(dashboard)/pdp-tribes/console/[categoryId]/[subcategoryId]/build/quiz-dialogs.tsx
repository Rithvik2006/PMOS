"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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
import { pdpQuizFormSchema } from "@/lib/validation/pdp-tribes";
import { createPdpQuiz, updatePdpQuiz, removePdpQuiz } from "@/lib/actions/pdp-tribes";
import { istInputToISOString, isoToISTInputValue } from "@/lib/date";
import type { Tables } from "@/lib/types/database.types";

type QuizState = {
  title: string;
  description: string;
  is_timed: boolean;
  allow_retakes: boolean;
  // datetime-local values, IST wall-clock
  starts_at: string;
  ends_at: string;
};

const emptyState: QuizState = {
  title: "",
  description: "",
  is_timed: false,
  allow_retakes: false,
  starts_at: "",
  ends_at: "",
};

function stateFromQuiz(quiz: Tables<"pdp_quizzes">): QuizState {
  return {
    title: quiz.title,
    description: quiz.description ?? "",
    is_timed: quiz.is_timed,
    allow_retakes: quiz.allow_retakes,
    starts_at: quiz.starts_at ? isoToISTInputValue(quiz.starts_at) : "",
    ends_at: quiz.ends_at ? isoToISTInputValue(quiz.ends_at) : "",
  };
}

function QuizFields({ state, setState }: { state: QuizState; setState: (s: QuizState) => void }) {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-sm font-medium" htmlFor="quiz-title">
          Quiz name
        </label>
        <Input
          id="quiz-title"
          value={state.title}
          onChange={(e) => setState({ ...state, title: e.target.value })}
          placeholder="e.g. Week 1 check"
        />
      </div>
      <div className="space-y-1.5">
        <label className="text-sm font-medium" htmlFor="quiz-description">
          Description (optional)
        </label>
        <Textarea
          id="quiz-description"
          rows={3}
          value={state.description}
          onChange={(e) => setState({ ...state, description: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Timing</p>
        <div className="flex gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              className="size-4"
              checked={!state.is_timed}
              onChange={() => setState({ ...state, is_timed: false })}
            />
            Not timed
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              className="size-4"
              checked={state.is_timed}
              onChange={() => setState({ ...state, is_timed: true })}
            />
            Timed
          </label>
        </div>
      </div>
      {state.is_timed && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="quiz-starts">
              Start (IST)
            </label>
            <Input
              id="quiz-starts"
              type="datetime-local"
              value={state.starts_at}
              onChange={(e) => setState({ ...state, starts_at: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="quiz-ends">
              End (IST)
            </label>
            <Input
              id="quiz-ends"
              type="datetime-local"
              value={state.ends_at}
              onChange={(e) => setState({ ...state, ends_at: e.target.value })}
            />
          </div>
          <p className="text-muted-foreground text-xs sm:col-span-2">
            Junior Managers can only take the quiz between these times.
          </p>
        </div>
      )}
      <label className="flex items-start gap-2 text-sm">
        <Checkbox
          id="quiz-allow-retakes"
          checked={state.allow_retakes}
          onCheckedChange={(v) => setState({ ...state, allow_retakes: !!v })}
          className="mt-0.5"
        />
        <span>
          <span className="font-medium">Allow retakes</span>
          <span className="text-muted-foreground block text-xs">
            Off: one attempt each. On: a Junior Manager who fails can try again{state.is_timed ? " while it's open" : ""}.
          </span>
        </span>
      </label>
    </div>
  );
}

// Validates on the client so a missing/inverted window shows its message
// before anything is sent.
function toValues(subcategoryId: string, state: QuizState) {
  const result = pdpQuizFormSchema.safeParse({
    subcategory_id: subcategoryId,
    title: state.title,
    description: state.description,
    is_timed: state.is_timed,
    allow_retakes: state.allow_retakes,
    starts_at: state.is_timed && state.starts_at ? istInputToISOString(state.starts_at) : null,
    ends_at: state.is_timed && state.ends_at ? istInputToISOString(state.ends_at) : null,
  });
  if (!result.success) throw new Error(result.error.issues[0]?.message ?? "Check the quiz details");
  return result.data;
}

export function AddQuizDialog({ subcategoryId }: { subcategoryId: string }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<QuizState>(emptyState);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();

  async function handleSubmit() {
    setIsSubmitting(true);
    try {
      await createPdpQuiz(toValues(subcategoryId, state));
      toast.success("Quiz created");
      setOpen(false);
      setState(emptyState);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create quiz");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>New quiz</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New quiz</DialogTitle>
        </DialogHeader>
        <QuizFields state={state} setState={setState} />
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? "Creating..." : "Create quiz"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EditQuizDialog({ quiz }: { quiz: Tables<"pdp_quizzes"> }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<QuizState>(() => stateFromQuiz(quiz));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();

  async function handleSubmit() {
    setIsSubmitting(true);
    try {
      await updatePdpQuiz(quiz.id, toValues(quiz.subcategory_id, state));
      toast.success("Quiz updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update quiz");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setState(stateFromQuiz(quiz));
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" />}>Edit quiz</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit quiz</DialogTitle>
        </DialogHeader>
        <QuizFields state={state} setState={setState} />
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteQuizButton({ quiz }: { quiz: Tables<"pdp_quizzes"> }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleDelete() {
    if (!window.confirm(`Delete "${quiz.title}"? Its questions and everyone's attempts at it are deleted too.`)) return;
    setIsPending(true);
    try {
      await removePdpQuiz(quiz.id, quiz.subcategory_id);
      toast.success("Quiz deleted");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete quiz");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="destructive" size="sm" onClick={handleDelete} disabled={isPending}>
      Delete quiz
    </Button>
  );
}
