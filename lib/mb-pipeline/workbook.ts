import { readResponseWorkbook } from "@/lib/response-workbook";
import type { FormField, PipelineResponse } from "./model";

const headers: Record<FormField, RegExp> = {
  interest: /how do you currently perceive the idea/i,
  motivators: /what would motivate you/i,
  concerns: /what concerns you most/i,
  confidence: /what would make you feel more confident/i,
  misconceptions: /biggest misconception/i,
  exploration: /encourage you to actively explore/i,
  decidingFactor: /biggest factor influencing/i,
  readiness: /how prepared do you currently feel/i,
  explorePortfolios: /which portfolios would you like to explore/i,
  remarks: /anything you want to share/i,
};

export async function readPipelineWorkbook(file: File): Promise<PipelineResponse[]> {
  const { columns, body } = await readResponseWorkbook(file);
  const find = (pattern: RegExp) => columns.find(([, header]) => pattern.test(header))?.[0];
  const name = find(/^(?:full\s+)?name\s*:?$/i);
  const portfolio = find(/current portfolio/i);
  const fields = (Object.keys(headers) as FormField[]).map((field) => [field, find(headers[field])] as const);
  if (!name || !portfolio || !find(headers.interest) || !find(headers.readiness)) {
    throw new Error("Choose the Excel export of the Managerial Board Interest & Readiness Form.");
  }
  const preferences = columns.flatMap(([key, label]) => {
    const choice = label.match(/\[([^\]]+)\]\s*$/)?.[1]?.trim();
    return choice && /rate your choice|portfolio do you prefer/i.test(label) ? [[key, choice] as const] : [];
  });
  const responses = body.filter((row) => row[name]);
  if (!responses.length || responses.length > 1000) throw new Error("The workbook must contain between 1 and 1,000 named responses.");
  return responses.map((row) => ({
    name: row[name],
    portfolio: row[portfolio] ?? "",
    answers: Object.fromEntries(fields.flatMap(([field, key]) => key && row[key] ? [[field, row[key]]] : [])),
    preferences: preferences.flatMap(([key, portfolio]) => {
      const value = row[key] ?? "";
      return ([1, 2] as const).flatMap((rank) =>
        new RegExp(rank === 1 ? "\\b1st choice\\b" : "\\b2nd choice\\b", "i").test(value) ? [{ portfolio, rank }] : []);
    }),
  }));
}
