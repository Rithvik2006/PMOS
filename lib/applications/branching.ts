import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database.types";
import { QUESTION_TYPES_WITH_BRANCHING, BRANCH_NEXT, BRANCH_SUBMIT, type ApplicationAnswers } from "@/lib/validation/applications";

// Only required questions actually reachable via the branch the filler
// took should be enforced — replays the same section-to-section walk the
// fill form does client-side (per-question branching, falling back to a
// section's own default_next, falling back to document order) so a
// question inside a skipped branch never blocks submission.
export async function computeVisitedSectionIds(
  supabase: SupabaseClient<Database>,
  applicationId: string,
  answers: ApplicationAnswers,
): Promise<Set<string>> {
  const [{ data: sections }, { data: questions }] = await Promise.all([
    supabase
      .from("application_sections")
      .select("id, section_order, default_next")
      .eq("application_id", applicationId)
      .order("section_order", { ascending: true }),
    supabase
      .from("application_questions")
      .select("id, section_id, question_type, branching")
      .eq("application_id", applicationId),
  ]);
  const orderedSections = sections ?? [];
  const questionsBySection = new Map<string, typeof questions>();
  for (const q of questions ?? []) {
    questionsBySection.set(q.section_id, [...(questionsBySection.get(q.section_id) ?? []), q]);
  }

  const visited = new Set<string>();
  let currentId: string | null = orderedSections[0]?.id ?? null;
  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const index = orderedSections.findIndex((s) => s.id === currentId);
    const section = orderedSections[index];
    const defaultNextId = orderedSections[index + 1]?.id ?? null;

    let target: string = defaultNextId ? BRANCH_NEXT : BRANCH_SUBMIT;
    let resolved = false;
    for (const q of questionsBySection.get(currentId) ?? []) {
      if (!QUESTION_TYPES_WITH_BRANCHING.has(q.question_type) || !q.branching) continue;
      const branching = q.branching as Record<string, string>;
      const answer = answers[q.id];
      if (typeof answer === "string" && answer in branching) {
        target = branching[answer];
        resolved = true;
        break;
      }
      if ("__default__" in branching) {
        target = branching.__default__;
        resolved = true;
        break;
      }
    }
    if (!resolved && section?.default_next) target = section.default_next;

    if (target === BRANCH_SUBMIT) break;
    currentId = target === BRANCH_NEXT ? defaultNextId : target;
  }
  return visited;
}
