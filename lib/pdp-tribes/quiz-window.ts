// Whether a PDP quiz can be taken right now. An untimed quiz is always open;
// a timed one only between its start and end (inclusive of the start).
export type PdpQuizWindowState = "open" | "upcoming" | "closed";

export function pdpQuizWindowState(
  quiz: { is_timed: boolean; starts_at: string | null; ends_at: string | null },
  now = new Date(),
): PdpQuizWindowState {
  if (!quiz.is_timed) return "open";
  if (quiz.starts_at && now < new Date(quiz.starts_at)) return "upcoming";
  if (quiz.ends_at && now >= new Date(quiz.ends_at)) return "closed";
  return "open";
}
