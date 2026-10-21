import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { GbmReport } from "@/lib/gb-meetings/report";

// Claude reads a GB Meeting's remarks and text answers and writes an
// overall, per-section and per-team summary. Only the section, question,
// team and the answer/remark are sent — never a JM's name — so the summary
// is safe to show in both the named and the anonymous report.

export const GBM_SUMMARY_MODEL = "claude-opus-5-5";

export const gbmAiSummarySchema = z.object({
  overall: z.object({
    summary: z.string().describe("3-6 sentence summary of the whole meeting's feedback."),
    themes: z.array(z.string()).describe("Recurring themes across sections and teams, most common first."),
    concerns: z.array(z.string()).describe("Issues that need attention from the PM team, most serious first."),
    suggested_actions: z.array(z.string()).describe("Concrete next steps for the PM team."),
  }),
  sections: z.array(
    z.object({
      section: z.string().describe("The section name exactly as given."),
      summary: z.string().describe("2-4 sentences on what members said in this section."),
    }),
  ),
  teams: z.array(
    z.object({
      team: z.string().describe("The team name exactly as given."),
      summary: z.string().describe("2-4 sentences on this team's feedback and how it differs from the rest."),
    }),
  ),
});
export type GbmAiSummary = z.infer<typeof gbmAiSummarySchema>;

const SYSTEM_PROMPT = `You summarise feedback from an AIESEC GB (General Body) Meeting for the People Management team, who use it to look after Junior Managers and support their Team Leaders (TLs).

You get the meeting's questions grouped by section. For each question there are the aggregate numbers and every member's answer with any remark, labelled only by team. Remarks are short notes typed during the meeting.

Write:
- overall: a short summary of the whole meeting, the recurring themes, the concerns that need attention, and concrete suggested actions for the PM team.
- sections: one entry per section that has any remarks or text answers, in the order given.
- teams: one entry per team that has any remarks or text answers.

Ground every statement in the answers and remarks given; when the numbers matter (low averages, many "No" answers, low NPS), mention them. If a section or team has little to go on, say so briefly rather than padding. Never name or identify individual members, even if a remark contains a name — refer to "a member" or "some members of <team>". TLs may be referred to by their team. Write plainly, in British/Indian English, without marketing language.`;

function formatAnswer(type: string, e: { rating: number | null; yesNo: boolean | null; text: string | null }) {
  if (type === "yes_no") return e.yesNo === null ? "no answer" : e.yesNo ? "Yes" : "No";
  if (type === "text") return e.text?.trim() || "no answer";
  return e.rating === null ? "no answer" : `${e.rating}/10`;
}

// The model input: sections → questions → per-team entries, no names.
export function buildSummaryInput(report: GbmReport, departmentName: string) {
  const lines: string[] = [`Department: ${departmentName}`, `Attendance: ${report.present} of ${report.invited} JMs present`, ""];
  for (const s of report.sections) {
    lines.push(`## Section: ${s.section}`);
    for (const q of s.questions) {
      const stats =
        q.type === "yes_no"
          ? q.yesPercent === null ? "no answers" : `${q.yesPercent}% Yes (${q.yesCount} yes, ${q.noCount} no)`
          : q.type === "text"
            ? `${q.answered} answers`
            : q.average === null ? "no answers" : `average ${q.average}/10${q.nps !== null ? `, NPS ${q.nps}` : ""}`;
      lines.push(`### Q: ${q.text} [${stats}]`);
      for (const e of q.entries) {
        const remark = e.remarks?.trim() ? ` — remark: ${e.remarks.trim()}` : "";
        lines.push(`- (${e.team}) ${formatAnswer(q.type, e)}${remark}`);
      }
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function hasSomethingToSummarise(report: GbmReport) {
  return report.questions.some((q) => q.entries.some((e) => e.remarks?.trim() || (q.type === "text" && e.text?.trim())));
}

export class GbmSummaryError extends Error {}

export async function generateGbmAiSummary(report: GbmReport, departmentName: string): Promise<GbmAiSummary> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new GbmSummaryError("AI summaries aren't set up yet: ANTHROPIC_API_KEY is missing on the server.");
  }
  const client = new Anthropic();

  let response;
  try {
    response = await client.beta.messages.parse({
      model: GBM_SUMMARY_MODEL,
      max_tokens: 16000,
      // Server-side fallback: if a safety classifier declines, the API
      // retries on a suitable model inside the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(gbmAiSummarySchema) },
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildSummaryInput(report, departmentName) }],
    });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      throw new GbmSummaryError("The AI summary service rejected the API key. Check ANTHROPIC_API_KEY.");
    }
    if (error instanceof Anthropic.RateLimitError) {
      throw new GbmSummaryError("The AI summary service is busy. Try again in a minute.");
    }
    if (error instanceof Anthropic.APIError) {
      throw new GbmSummaryError(`The AI summary service failed (${error.status ?? "network error"}). Try again.`);
    }
    throw error;
  }

  if (response.stop_reason === "refusal") {
    throw new GbmSummaryError("The AI declined to summarise this meeting's remarks.");
  }
  if (response.stop_reason === "max_tokens" || !response.parsed_output) {
    throw new GbmSummaryError("The AI summary came back incomplete. Try again.");
  }
  return response.parsed_output;
}
