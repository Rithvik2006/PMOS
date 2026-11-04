"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { X } from "lucide-react";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  pdpQuizQuestionFormSchema,
  PDP_QUIZ_QUESTION_TYPES,
  PDP_QUIZ_QUESTION_TYPE_LABELS,
  type PdpQuizQuestionType,
} from "@/lib/validation/pdp-tribes";
import { addPdpQuizQuestion, updatePdpQuizQuestion, removePdpQuizQuestion } from "@/lib/actions/pdp-tribes";
import { MemberAssignmentField, type EnrolledMemberOption } from "./member-assignment-field";
import type { Tables } from "@/lib/types/database.types";

type FormState = {
  question_text: string;
  question_type: PdpQuizQuestionType;
  points: number;
  is_published: boolean;
  assignedTeamMemberIds: string[];
  // single/multi choice
  choices: string[];
  correctIndex: number;
  correctIndices: Set<number>;
  // true/false
  correctBool: boolean;
  // matching
  left: string[];
  right: string[];
  // rating
  min: number;
  max: number;
  correctValue: number;
  tolerance: number;
  // short answer
  keywords: string;
  matchMode: "any" | "all";
  caseSensitive: boolean;
};

function defaultState(): FormState {
  return {
    question_text: "",
    question_type: "single_choice",
    points: 1,
    is_published: true,
    assignedTeamMemberIds: [],
    choices: ["", ""],
    correctIndex: 0,
    correctIndices: new Set(),
    correctBool: true,
    left: ["", ""],
    right: ["", ""],
    min: 1,
    max: 5,
    correctValue: 3,
    tolerance: 0,
    keywords: "",
    matchMode: "any",
    caseSensitive: false,
  };
}

function stateFromQuestion(q: Tables<"pdp_quiz_questions"> & { assignments: { team_member_id: string }[] }): FormState {
  const opts = (q.options as Record<string, unknown>) ?? {};
  const s = defaultState();
  s.question_text = q.question_text;
  s.question_type = q.question_type as PdpQuizQuestionType;
  s.points = q.points;
  s.is_published = q.is_published;
  s.assignedTeamMemberIds = q.assignments.map((a) => a.team_member_id);
  if (q.question_type === "single_choice") {
    s.choices = (opts.choices as string[]) ?? s.choices;
    s.correctIndex = (opts.correctIndex as number) ?? 0;
  } else if (q.question_type === "multi_choice") {
    s.choices = (opts.choices as string[]) ?? s.choices;
    s.correctIndices = new Set((opts.correctIndices as number[]) ?? []);
  } else if (q.question_type === "true_false") {
    s.correctBool = (opts.correct as boolean) ?? true;
  } else if (q.question_type === "matching") {
    s.left = (opts.left as string[]) ?? s.left;
    s.right = (opts.right as string[]) ?? s.right;
  } else if (q.question_type === "rating") {
    s.min = (opts.min as number) ?? 1;
    s.max = (opts.max as number) ?? 5;
    s.correctValue = (opts.correctValue as number) ?? 3;
    s.tolerance = (opts.tolerance as number) ?? 0;
  } else if (q.question_type === "short_answer") {
    s.keywords = ((opts.keywords as string[]) ?? []).join(", ");
    s.matchMode = opts.matchMode === "all" ? "all" : "any";
    s.caseSensitive = !!opts.caseSensitive;
  }
  return s;
}

function buildOptions(s: FormState): Record<string, unknown> {
  switch (s.question_type) {
    case "single_choice":
      return { choices: s.choices, correctIndex: s.correctIndex };
    case "multi_choice":
      return { choices: s.choices, correctIndices: [...s.correctIndices] };
    case "true_false":
      return { correct: s.correctBool };
    case "matching":
      return { left: s.left, right: s.right, correctPairs: s.left.map((_, i) => i) };
    case "rating":
      return { min: s.min, max: s.max, correctValue: s.correctValue, tolerance: s.tolerance };
    case "short_answer":
      return {
        keywords: s.keywords.split(",").map((k) => k.trim()).filter(Boolean),
        matchMode: s.matchMode,
        caseSensitive: s.caseSensitive,
      };
  }
}

function ChoiceListEditor({
  choices,
  onChange,
  mode,
  correctIndex,
  correctIndices,
  onCorrectIndexChange,
  onToggleCorrectIndex,
}: {
  choices: string[];
  onChange: (choices: string[]) => void;
  mode: "single" | "multi";
  correctIndex?: number;
  correctIndices?: Set<number>;
  onCorrectIndexChange?: (i: number) => void;
  onToggleCorrectIndex?: (i: number) => void;
}) {
  return (
    <div className="space-y-2">
      <label className="text-sm font-medium">Choices (mark the correct one{mode === "multi" ? "s" : ""})</label>
      {choices.map((c, i) => (
        <div key={i} className="flex items-center gap-2">
          {mode === "single" ? (
            <input
              type="radio"
              checked={correctIndex === i}
              onChange={() => onCorrectIndexChange?.(i)}
              className="size-4"
            />
          ) : (
            <Checkbox checked={correctIndices?.has(i) ?? false} onCheckedChange={() => onToggleCorrectIndex?.(i)} />
          )}
          <Input
            value={c}
            onChange={(e) => {
              const next = [...choices];
              next[i] = e.target.value;
              onChange(next);
            }}
            placeholder={`Choice ${i + 1}`}
          />
          <Button type="button" variant="ghost" size="icon" onClick={() => onChange(choices.filter((_, idx) => idx !== i))}>
            <X className="size-4" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...choices, ""])}>
        Add choice
      </Button>
    </div>
  );
}

function QuizQuestionFields({
  state,
  setState,
  members,
}: {
  state: FormState;
  setState: (s: FormState) => void;
  members: EnrolledMemberOption[];
}) {
  return (
    <>
      <div className="space-y-2">
        <label className="text-sm font-medium">Question</label>
        <Input value={state.question_text} onChange={(e) => setState({ ...state, question_text: e.target.value })} />
      </div>
      <div className="space-y-2">
        <label className="text-sm font-medium">Type</label>
        <Select
          value={state.question_type}
          onValueChange={(v) =>
            v &&
            setState({
              ...defaultState(),
              question_text: state.question_text,
              points: state.points,
              is_published: state.is_published,
              assignedTeamMemberIds: state.assignedTeamMemberIds,
              question_type: v as PdpQuizQuestionType,
            })
          }
        >
          <SelectTrigger className="w-full">
            <SelectValue>{(v: string | null) => PDP_QUIZ_QUESTION_TYPE_LABELS[(v ?? "single_choice") as PdpQuizQuestionType]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {PDP_QUIZ_QUESTION_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {PDP_QUIZ_QUESTION_TYPE_LABELS[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <label className="text-sm font-medium">Points</label>
        <Input type="number" value={state.points} onChange={(e) => setState({ ...state, points: e.target.valueAsNumber })} />
      </div>

      {state.question_type === "single_choice" && (
        <ChoiceListEditor
          choices={state.choices}
          onChange={(choices) => setState({ ...state, choices })}
          mode="single"
          correctIndex={state.correctIndex}
          onCorrectIndexChange={(i) => setState({ ...state, correctIndex: i })}
        />
      )}
      {state.question_type === "multi_choice" && (
        <ChoiceListEditor
          choices={state.choices}
          onChange={(choices) => setState({ ...state, choices })}
          mode="multi"
          correctIndices={state.correctIndices}
          onToggleCorrectIndex={(i) => {
            const next = new Set(state.correctIndices);
            if (next.has(i)) next.delete(i);
            else next.add(i);
            setState({ ...state, correctIndices: next });
          }}
        />
      )}
      {state.question_type === "true_false" && (
        <div className="space-y-2">
          <label className="text-sm font-medium">Correct answer</label>
          <Select value={String(state.correctBool)} onValueChange={(v) => setState({ ...state, correctBool: v === "true" })}>
            <SelectTrigger className="w-full">
              <SelectValue>{(v: string | null) => (v === "false" ? "False" : "True")}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="true">True</SelectItem>
              <SelectItem value="false">False</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
      {state.question_type === "matching" && (
        <div className="space-y-2">
          <label className="text-sm font-medium">Pairs (left matches right, same row)</label>
          {state.left.map((l, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input
                value={l}
                onChange={(e) => {
                  const next = [...state.left];
                  next[i] = e.target.value;
                  setState({ ...state, left: next });
                }}
                placeholder="Left"
              />
              <Input
                value={state.right[i] ?? ""}
                onChange={(e) => {
                  const next = [...state.right];
                  next[i] = e.target.value;
                  setState({ ...state, right: next });
                }}
                placeholder="Right"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() =>
                  setState({
                    ...state,
                    left: state.left.filter((_, idx) => idx !== i),
                    right: state.right.filter((_, idx) => idx !== i),
                  })
                }
              >
                <X className="size-4" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setState({ ...state, left: [...state.left, ""], right: [...state.right, ""] })}
          >
            Add pair
          </Button>
        </div>
      )}
      {state.question_type === "rating" && (
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-2">
            <label className="text-sm font-medium">Min</label>
            <Input type="number" value={state.min} onChange={(e) => setState({ ...state, min: e.target.valueAsNumber })} />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Max</label>
            <Input type="number" value={state.max} onChange={(e) => setState({ ...state, max: e.target.valueAsNumber })} />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Correct value</label>
            <Input
              type="number"
              value={state.correctValue}
              onChange={(e) => setState({ ...state, correctValue: e.target.valueAsNumber })}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Tolerance (±)</label>
            <Input
              type="number"
              value={state.tolerance}
              onChange={(e) => setState({ ...state, tolerance: e.target.valueAsNumber })}
            />
          </div>
        </div>
      )}
      {state.question_type === "short_answer" && (
        <div className="space-y-2">
          <div className="space-y-2">
            <label className="text-sm font-medium">Keywords (comma-separated)</label>
            <Input value={state.keywords} onChange={(e) => setState({ ...state, keywords: e.target.value })} placeholder="e.g. teamwork, collaboration" />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Match mode</label>
            <Select value={state.matchMode} onValueChange={(v) => v && setState({ ...state, matchMode: v as "any" | "all" })}>
              <SelectTrigger className="w-full">
                <SelectValue>{(v: string | null) => (v === "all" ? "All keywords required" : "Any keyword matches")}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any keyword matches</SelectItem>
                <SelectItem value="all">All keywords required</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <Checkbox checked={state.caseSensitive} onCheckedChange={(v) => setState({ ...state, caseSensitive: !!v })} />
            Case-sensitive
          </label>
        </div>
      )}
      <label className="flex items-center gap-2 text-sm font-medium">
        <Checkbox checked={state.is_published} onCheckedChange={(v) => setState({ ...state, is_published: !!v })} />
        Visible to enrolled members
      </label>
      <MemberAssignmentField
        value={state.assignedTeamMemberIds}
        onChange={(ids) => setState({ ...state, assignedTeamMemberIds: ids })}
        members={members}
      />
    </>
  );
}

export function AddQuizQuestionDialog({
  subcategoryId,
  quizId,
  members,
}: {
  subcategoryId: string;
  quizId: string;
  members: EnrolledMemberOption[];
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<FormState>(defaultState());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();

  async function handleSubmit() {
    setIsSubmitting(true);
    try {
      const values = pdpQuizQuestionFormSchema.parse({
        subcategory_id: subcategoryId,
        quiz_id: quizId,
        question_text: state.question_text,
        question_type: state.question_type,
        options: buildOptions(state),
        points: state.points,
        is_published: state.is_published,
        assigned_team_member_ids: state.assignedTeamMemberIds,
      });
      await addPdpQuizQuestion(values);
      toast.success("Quiz question added");
      setOpen(false);
      setState(defaultState());
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add quiz question");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>Add question</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add quiz question</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <QuizQuestionFields state={state} setState={setState} members={members} />
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? "Adding..." : "Add question"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EditQuizQuestionDialog({
  question,
  members,
}: {
  question: Tables<"pdp_quiz_questions"> & { assignments: { team_member_id: string }[] };
  members: EnrolledMemberOption[];
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<FormState>(() => stateFromQuestion(question));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();

  async function handleSubmit() {
    setIsSubmitting(true);
    try {
      const values = pdpQuizQuestionFormSchema.parse({
        subcategory_id: question.subcategory_id,
        quiz_id: question.quiz_id,
        question_text: state.question_text,
        question_type: state.question_type,
        options: buildOptions(state),
        points: state.points,
        is_published: state.is_published,
        assigned_team_member_ids: state.assignedTeamMemberIds,
      });
      await updatePdpQuizQuestion(question.id, values);
      toast.success("Quiz question updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update quiz question");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Edit</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit quiz question</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <QuizQuestionFields state={state} setState={setState} members={members} />
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteQuizQuestionButton({ id, subcategoryId }: { id: string; subcategoryId: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleDelete() {
    if (!window.confirm("Delete this quiz question?")) return;
    setIsPending(true);
    try {
      await removePdpQuizQuestion(id, subcategoryId);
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
