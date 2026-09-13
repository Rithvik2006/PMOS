"use client";

import { useRouter } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type FilterQuestion = { id: string; question_text: string; options: string[] };

export function ResponsesFilter({
  applicationId,
  questions,
  currentQuestionId,
  currentValue,
}: {
  applicationId: string;
  questions: FilterQuestion[];
  currentQuestionId: string | undefined;
  currentValue: string | undefined;
}) {
  const router = useRouter();
  const currentQuestion = questions.find((q) => q.id === currentQuestionId);

  function navigate(questionId: string, value?: string) {
    if (questionId === "__all__") {
      router.push(`/applications/${applicationId}/responses`);
      return;
    }
    const params = new URLSearchParams({ question: questionId });
    if (value && value !== "__any__") params.set("value", value);
    router.push(`/applications/${applicationId}/responses?${params.toString()}`);
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Select value={currentQuestionId ?? "__all__"} onValueChange={(v) => v && navigate(v)}>
        <SelectTrigger className="w-64">
          <SelectValue>
            {(v: string | null) =>
              !v || v === "__all__" ? "All questions" : (questions.find((q) => q.id === v)?.question_text ?? "All questions")
            }
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__all__">All questions</SelectItem>
          {questions.map((q) => (
            <SelectItem key={q.id} value={q.id}>
              {q.question_text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {currentQuestion && currentQuestion.options.length > 0 && (
        <Select value={currentValue ?? "__any__"} onValueChange={(v) => v && navigate(currentQuestion.id, v)}>
          <SelectTrigger className="w-48">
            <SelectValue>{(v: string | null) => (!v || v === "__any__" ? "Any answer" : v)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__any__">Any answer</SelectItem>
            {currentQuestion.options.map((opt) => (
              <SelectItem key={opt} value={opt}>
                {opt}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}
