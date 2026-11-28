import { MES_QUESTIONS, type MesRow } from "./model";

const openKeys = new Set(["AQ", "AV", "AW", "BA", "BE", "BH", "CD", "CO"]);
export const COMMENT_QUESTIONS = MES_QUESTIONS.filter((question) => openKeys.has(question.key));

const rules = {
  workload: { label: "Workload and time", pattern: /\b(workload|overwhelmed|burnout|time|hours|balance|deadline[s]?)\b/i },
  support: { label: "Leadership and support", pattern: /\b(mentor\w*|support\w*|leader\w*|guidance|feedback|coach\w*)\b/i },
  learning: { label: "Learning and growth", pattern: /\b(learn\w*|train\w*|develop\w*|skill[s]?|grow\w*|onboard\w*)\b/i },
  communication: { label: "Communication and clarity", pattern: /\b(communicat\w*|clarity|clear|information|updates|expectation[s]?)\b/i },
  community: { label: "Team and belonging", pattern: /\b(team\w*|bond\w*|belong\w*|community|friend\w*|culture|connect\w*)\b/i },
  recognition: { label: "Recognition and motivation", pattern: /\b(recogni\w*|reward\w*|appreciat\w*|motivat\w*)\b/i },
  opportunities: { label: "Opportunities and events", pattern: /\b(opportunit\w*|exchange\w*|conference\w*|event[s]?|role[s]?)\b/i },
} as const;
export type CommentTheme = keyof typeof rules;
export const COMMENT_THEMES = Object.keys(rules) as CommentTheme[];
export const commentThemeLabel = (theme: CommentTheme) => rules[theme].label;

function classify(text: string) {
  return COMMENT_THEMES.filter((theme) => rules[theme].pattern.test(text));
}

export function collectCommentThemes(answers: Record<string, string>) {
  const result: NonNullable<MesRow["commentThemes"]> = {};
  for (const question of MES_QUESTIONS) {
    if (!openKeys.has(question.target) || Object.hasOwn(result, question.target)) continue;
    const answer = answers[question.key]?.trim();
    if (answer && !/^(?:n\s*\/?\s*a|none|nil|not applicable|[-.]+)$/i.test(answer)) {
      result[question.target] = classify(answer);
    }
  }
  return result;
}

export function validateCommentThemes(raw: Record<string, string[]> | undefined): NonNullable<MesRow["commentThemes"]> {
  if (!raw) return {};
  return Object.fromEntries(COMMENT_QUESTIONS.flatMap(({ key }) => Object.hasOwn(raw, key)
    ? [[key, COMMENT_THEMES.filter((theme) => raw[key].includes(theme))]]
    : []));
}

export function summarizeComments(rows: MesRow[]) {
  const remarks = rows.map((row) => row.commentThemes ?? collectCommentThemes(row.answers));
  return COMMENT_QUESTIONS.map((question) => {
    const responses = remarks.filter((row) => Object.hasOwn(row, question.key));
    const themes = COMMENT_THEMES.map((theme) => ({
      label: commentThemeLabel(theme),
      count: responses.filter((row) => row[question.key].includes(theme)).length,
    })).sort((a, b) => b.count - a.count);
    return { ...question, count: responses.length, themes };
  });
}
