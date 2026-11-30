export const categoryLabels = {
  "1": "Will Apply", "2": "Won’t Apply", "3": "Need a Push", "4.1": "Solvable Barrier", "4.2": "Unsolvable Barrier",
};
export type Category = keyof typeof categoryLabels;
export const categories = ["1", "2", "3", "4.1", "4.2"] as const;

const pushActions = {
  "Needs inspiration": "Book a direct session with LCP/EB to share the why-MB vision. Connect with a current MB alum. Invite to next summit.",
  "Needs LCP/EB call": "Flag to LCP for a personal call. Prepare a brief on their potential and hesitation.",
  "Needs role clarity": "Walk them through exactly what the target role looks like day-to-day. Shadow opportunity if possible. Share the JD.",
  "Needs peer push": "Connect with 2-3 peers who are applying. Build a small cohort for peer accountability.",
};
const barrierActions = {
  "Time management": "Co-create a time-block plan showing how MB workload can coexist with current commitments. Share examples.",
  "Academic pressure": "Map MB timeline against exam schedule. Check for lighter-demand roles. Connect with seniors who managed this.",
  "Confidence / imposter syndrome": "Run a structured feedback session to show impact data. Pair with a mentor. Have LCP affirm their potential.",
  "Fear of MB interview": "Run 2-3 mock MB interviews. Share question banks. Debrief after each. Normalize imperfection.",
  "Portfolio gaps": "Identify 1-2 stretch projects to own in the next 6 weeks. Document outcomes as portfolio evidence.",
};
const specificActions: Partial<Record<Category, Record<string, string>>> = { "3": pushActions, "4.1": barrierActions };
export const subtypesFor = (category: Category) => {
  const actions = specificActions[category];
  return actions ? [...Object.keys(actions), "Other"] : [];
};

export const formFields = {
  interest: "Current interest", motivators: "Motivators", concerns: "Concerns",
  confidence: "What would build confidence", misconceptions: "Misconceptions",
  exploration: "What would encourage exploration", decidingFactor: "Deciding factor",
  readiness: "Readiness to lead a team", explorePortfolios: "Portfolios to explore", remarks: "Additional remarks",
};
export type FormField = keyof typeof formFields;
export type PipelineResponse = {
  name: string;
  portfolio: string;
  answers: Partial<Record<FormField, string>>;
  preferences: { portfolio: string; rank: 1 | 2 }[];
};
export type PipelineReview = {
  category: Category | "";
  subtype: string;
  role: string;
  tenure: string;
  notes: string;
  targetRole: string;
  wayforward: string;
  owner: string;
};
export type PipelineMember = PipelineResponse & { id: string; review?: PipelineReview; reviewedAt?: string };
export type Pipeline = { id: string; title: string; updatedAt: string; members: PipelineMember[] };
export type PipelineCollection = { imports: Pipeline[] };

export function workbookAction(category: Category | "", subtype: string, target: string) {
  if (!category) return "";
  if (category === "1") return `Confirm role preference (${target || "open"}). Share MB timeline and prep resources. Schedule a check-in 2 weeks before deadline.`;
  if (category === "2") return "No action needed for MB pipeline. Acknowledge their journey, offboard gracefully, explore referrals.";
  if (category === "4.2") return "Do NOT push for MB application. Check in as a human. Ensure they know the door is not closed forever.";
  const actions = specificActions[category] ?? {};
  if (Object.hasOwn(actions, subtype)) return actions[subtype];
  return category === "3"
    ? "Have a deeper 1:1. Understand root of hesitation — vision, confidence, or belonging? Route to the right intervention."
    : "Review their noted context. Design a custom support plan based on the specific barrier mentioned.";
}

export function suggestedOutcome(response: PipelineResponse): { category: Category | ""; subtype: string; reason: string } {
  const interest = response.answers.interest?.toLowerCase() ?? "";
  const factor = response.answers.decidingFactor?.toLowerCase() ?? "";
  const support = response.answers.confidence?.toLowerCase() ?? "";
  const readiness = response.answers.readiness?.toLowerCase() ?? "";
  if (interest.includes("don't see myself pursuing") || interest.includes("don’t see myself pursuing")) {
    return { category: "2", subtype: "", reason: "The respondent said they do not see themselves pursuing MB. Confirm their reason before assigning a final category." };
  }
  const interested = interest.includes("genuinely aspire") || interest.includes("consider if the opportunity");
  const curious = interest.includes("haven't really thought") || interest.includes("haven’t really thought");
  if (!(interested || curious)) return { category: "", subtype: "", reason: "Review the answer about interest before choosing a category." };
  const barriers: [RegExp, string][] = [
    [/\b(interviews?|selection anxiety)\b/, "Fear of MB interview"],
    [/\b(academics?|exams?|classes|studies|college work)\b/, "Academic pressure"],
    [/\b(time|schedule|commitments?|workload)\b/, "Time management"],
    [/\b(confidence|imposter|impostor|self.doubt)\b/, "Confidence / imposter syndrome"],
    [/\b(experience|portfolio gaps?|inexperience)\b/, "Portfolio gaps"],
  ];
  const barrier = interested && barriers.find(([match]) => match.test(factor));
  if (barrier) return { category: "4.1", subtype: barrier[1], reason: "A potential support need is mentioned in the deciding factor. Confirm the context at the 1:1." };
  if (interest.includes("genuinely aspire") && readiness.includes("ready and willing") && !readiness.includes("don't see myself")) {
    return { category: "1", subtype: "", reason: "The respondent expressed strong interest and selected readiness to take ownership. Confirm intent and check for blockers." };
  }
  const subtype = /understanding what an mb|expectations/.test(support) ? "Needs role clarity"
    : /speaking to current|previous mb/.test(support) ? "Needs peer push"
    : /impact and growth/.test(support) ? "Needs inspiration" : "";
  return { category: "3", subtype, reason: "The response indicates interest or curiosity. Confirm what would help them decide." };
}

export function rankedPortfolios(preferences: PipelineResponse["preferences"], rank: 1 | 2) {
  return [...new Set(preferences.filter((item) => item.rank === rank)
    .map((item) => item.portfolio.trim()).filter((portfolio) => portfolio && !/^n\.?a\.?$/i.test(portfolio)))];
}

export function suggestedTarget(response: PipelineResponse) {
  const first = rankedPortfolios(response.preferences, 1);
  return first.length === 1 ? first[0] : "";
}

export function effectiveOutcome(member: PipelineMember) {
  const suggestion = suggestedOutcome(member);
  return {
    category: member.review?.category ?? suggestion.category,
    subtype: member.review?.subtype ?? suggestion.subtype,
    target: member.review?.targetRole ?? suggestedTarget(member),
    suggestion,
  };
}

export function responseKey(row: PipelineResponse) {
  return [row.name, row.portfolio].map((value) => value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ")).join("\0");
}
