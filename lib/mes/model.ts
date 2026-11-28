import questions from "./questions.json";
import type { CommentTheme } from "./comments";
import choices from "./choices.json";
import { normalize } from "./normalize";
import { leadershipPosition } from "./leadership-position";

export { normalize } from "./normalize";

export const MES_ROLES = {
  lcp: "LCP",
  vice_president: "Vice President (EB)",
  pm_manager: "PM Manager",
  senior_manager: "Senior Manager (MB)",
  junior_manager: "Junior Manager (GB)",
  administrator: "Administrator",
};

export type MesTeam = { id: string; label: string; department: string };
export type MesPerson = { id: string; name: string; emails: string[]; department: string | null; team: string | null; role: string };
export type MesDirectory = { departments: { id: string; label: string }[]; teams: MesTeam[]; people: MesPerson[] };
export type MesRow = {
  department: string;
  team: string;
  role: string;
  person: string;
  name: string;
  answers: Record<string, string>;
  commentThemes?: Record<string, CommentTheme[]>;
};

export function column(index: number) {
  let label = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    label = String.fromCharCode(65 + (n - 1) % 26) + label;
  }
  return label;
}

const scores = new Set("R S T U V W X Y Z AA AB AC AD AE AF AH AI AL AM AN AO AP AS AT AX AZ BG BI BJ BM BN BW CB CC CF".split(" "));
const categories: Record<string, string[]> = choices;
const confidential = new Set("A B C D E CG CH CI CJ".split(" "));
const branches: Record<string, string> = {
  BI: "AO", BJ: "AP", BK: "AQ", BL: "AR", BM: "AS", BO: "AU", BP: "AV", BQ: "AW",
  BR: "BB", BS: "BC", BT: "BD", BU: "BE", BV: "BF", BW: "BG", BX: "BH",
};
export const MES_QUESTIONS = questions.map((label, index) => {
  const key = column(index);
  const target = branches[key] ?? key;
  return {
    key, label, target,
    kind: scores.has(target) ? "score" : categories[target] ? "choice" : "text",
    choices: categories[target] ?? [],
    confidential: confidential.has(key),
  };
});

const questionByKey = new Map(MES_QUESTIONS.map((question) => [question.key, question]));

export function orderedMesQuestions(sourceOrder?: string[]) {
  const keys = new Set<string>();
  for (const key of sourceOrder ?? MES_QUESTIONS.map((question) => question.key)) {
    const question = questionByKey.get(key);
    if (question && !question.confidential) keys.add(question.target);
  }
  return [...keys].map((key) => questionByKey.get(key)!);
}

export function cleanAnswer(key: string, value: string, named: boolean) {
  const question = MES_QUESTIONS.find((q) => q.key === key);
  if (!question || question.confidential) return "";
  const trimmed = value.trim();
  if (question.kind === "score") {
    return /^\d+(?:\.0+)?$/.test(trimmed) && Number(trimmed) <= 10 ? String(Number(trimmed)) : "";
  }
  if (question.kind === "choice") {
    return question.choices.find((option) => normalize(option) === normalize(trimmed)) ?? "";
  }
  if (question.target === "BD" && !named) return leadershipPosition(trimmed);
  return named ? trimmed.slice(0, 4000) : "";
}

export const identityHeader = /^(?:(?:what is )?(?:your )?(?:(?:first|last|preferred|respondent|member|full) )?name\??|.*\b(?:e-?mail|phone|mobile|respondent id|member id)\b.*)$/i;
