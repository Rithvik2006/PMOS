import type { PdpQuizQuestionType } from "@/lib/validation/pdp-tribes";

export type PdpQuizQuestionForGrading = {
  id: string;
  question_type: PdpQuizQuestionType;
  options: Record<string, unknown>;
  points: number;
};

export type PdpQuizGradeResult = {
  score: number;
  maxScore: number;
  passed: boolean;
  perQuestion: Record<string, { awarded: number; possible: number }>;
};

function gradeOne(question: PdpQuizQuestionForGrading, answer: unknown): number {
  const points = question.points;
  const opts = question.options;

  switch (question.question_type) {
    case "single_choice": {
      const correctIndex = opts.correctIndex;
      return typeof answer === "number" && answer === correctIndex ? points : 0;
    }
    case "true_false": {
      const correct = opts.correct;
      return typeof answer === "boolean" && answer === correct ? points : 0;
    }
    case "multi_choice": {
      const correctIndices = Array.isArray(opts.correctIndices) ? (opts.correctIndices as number[]) : [];
      if (!Array.isArray(answer)) return 0;
      const submitted = new Set(answer as number[]);
      const correct = new Set(correctIndices);
      if (submitted.size !== correct.size) return 0;
      for (const v of submitted) if (!correct.has(v)) return 0;
      return points;
    }
    case "rating": {
      const correctValue = Number(opts.correctValue);
      const tolerance = Number(opts.tolerance ?? 0);
      if (typeof answer !== "number" || Number.isNaN(correctValue)) return 0;
      return Math.abs(answer - correctValue) <= tolerance ? points : 0;
    }
    case "matching": {
      // Submitted answer is the chosen right-hand TEXT per left item (not
      // an index) — the quiz UI is free to shuffle the right column for
      // display without needing to reverse-map indices, and the server
      // never has to hand the client which position is correct.
      const right = Array.isArray(opts.right) ? (opts.right as string[]) : [];
      const correctPairs = Array.isArray(opts.correctPairs) ? (opts.correctPairs as number[]) : [];
      if (!Array.isArray(answer) || correctPairs.length === 0) return 0;
      let correctCount = 0;
      for (let i = 0; i < correctPairs.length; i++) {
        if (answer[i] === right[correctPairs[i]]) correctCount++;
      }
      return (points * correctCount) / correctPairs.length;
    }
    case "short_answer": {
      if (typeof answer !== "string") return 0;
      const keywords = Array.isArray(opts.keywords) ? (opts.keywords as string[]) : [];
      const matchMode = opts.matchMode === "all" ? "all" : "any";
      const caseSensitive = !!opts.caseSensitive;
      const haystack = caseSensitive ? answer : answer.toLowerCase();
      const matches = keywords.map((kw) => haystack.includes(caseSensitive ? kw : kw.toLowerCase()));
      const ok = matchMode === "all" ? matches.every(Boolean) : matches.some(Boolean);
      return ok ? points : 0;
    }
    default:
      return 0;
  }
}

// Strips the correct-answer fields out of a quiz question's `options`
// before it's sent to the browser for a JM to take the quiz — e.g. never
// send `correctIndex`, `keywords`, or `correctPairs` to the client.
export function getPublicQuizOptions(
  questionType: PdpQuizQuestionType,
  options: Record<string, unknown>,
): Record<string, unknown> {
  switch (questionType) {
    case "single_choice":
    case "multi_choice":
      return { choices: options.choices ?? [] };
    case "true_false":
      return {};
    case "matching":
      return { left: options.left ?? [], right: options.right ?? [] };
    case "rating":
      return { min: options.min, max: options.max };
    case "short_answer":
      return {};
    default:
      return {};
  }
}

export function gradePdpQuiz(
  questions: PdpQuizQuestionForGrading[],
  answers: Record<string, unknown>,
  passThresholdPct: number,
): PdpQuizGradeResult {
  let score = 0;
  let maxScore = 0;
  const perQuestion: PdpQuizGradeResult["perQuestion"] = {};

  for (const q of questions) {
    const awarded = gradeOne(q, answers[q.id]);
    score += awarded;
    maxScore += q.points;
    perQuestion[q.id] = { awarded, possible: q.points };
  }

  const pct = maxScore > 0 ? (score / maxScore) * 100 : 0;
  return { score, maxScore, passed: pct >= passThresholdPct, perQuestion };
}
