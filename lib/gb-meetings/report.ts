import type { GbmMeetingData } from "@/lib/gb-meetings/data";
import type { GbmAnswerType } from "@/lib/validation/gb-meetings";

// Pure report computation for a GB Meeting — no I/O, so the page can build
// both the named and the anonymous report from the same data.

export type AnswerEntry = {
  attendeeId: string;
  name: string;
  team: string;
  rating: number | null;
  yesNo: boolean | null;
  text: string | null;
  remarks: string | null;
};

export type QuestionStats = {
  id: string;
  sourceQuestionId: string | null;
  section: string;
  text: string;
  type: GbmAnswerType;
  answered: number;
  average: number | null; // ratings
  min: number | null;
  max: number | null;
  distribution: number[]; // index = rating value 0..10
  nps: number | null; // rating_0_10 only: % promoters (9-10) − % detractors (0-6)
  yesCount: number; // yes_no
  noCount: number;
  yesPercent: number | null;
  entries: AnswerEntry[]; // every answered entry (with remarks/text)
  previous: { average: number | null; yesPercent: number | null; nps: number | null } | null;
};

export type TeamBreakdown = {
  team: string;
  invited: number;
  present: number;
  // average per rating question id / yes% per yes_no question id
  values: Record<string, number | null>;
};

export type FollowUp = { name: string; team: string; question: string; answer: string; remarks: string | null };

export type GbmReport = {
  invited: number;
  present: number;
  attendancePercent: number;
  absent: { name: string; team: string; reason: string | null }[];
  presentNames: { name: string; team: string }[];
  questions: QuestionStats[];
  sections: { section: string; questions: QuestionStats[] }[];
  teams: TeamBreakdown[];
  followUps: FollowUp[];
  unanswered: number; // empty cells among present attendees
  hasPrevious: boolean;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

function npsScore(ratings: number[]) {
  if (ratings.length === 0) return null;
  const promoters = ratings.filter((r) => r >= 9).length;
  const detractors = ratings.filter((r) => r <= 6).length;
  return Math.round(((promoters - detractors) / ratings.length) * 100);
}

function isAnswered(type: GbmAnswerType, r: { rating: number | null; yes_no: boolean | null; text_answer: string | null }) {
  if (type === "yes_no") return r.yes_no !== null;
  if (type === "text") return !!r.text_answer?.trim();
  return r.rating !== null;
}

function questionSummary(data: GbmMeetingData) {
  const present = new Set(data.attendees.filter((a) => a.is_present).map((a) => a.id));
  const byQuestion = new Map<string, { ratings: number[]; yes: number; no: number }>();
  for (const q of data.questions) byQuestion.set(q.id, { ratings: [], yes: 0, no: 0 });
  for (const r of data.responses) {
    if (!present.has(r.attendee_id)) continue;
    const agg = byQuestion.get(r.meeting_question_id);
    if (!agg) continue;
    if (r.rating !== null) agg.ratings.push(r.rating);
    if (r.yes_no === true) agg.yes++;
    if (r.yes_no === false) agg.no++;
  }
  return byQuestion;
}

export function buildGbmReport(data: GbmMeetingData, previous: GbmMeetingData | null): GbmReport {
  const presentAttendees = data.attendees.filter((a) => a.is_present);
  const attendeeById = new Map(data.attendees.map((a) => [a.id, a]));
  const presentIds = new Set(presentAttendees.map((a) => a.id));

  // Previous meeting's per-question numbers, matched by bank question.
  const previousBySource = new Map<string, { average: number | null; yesPercent: number | null; nps: number | null }>();
  if (previous) {
    const prevSummary = questionSummary(previous);
    for (const q of previous.questions) {
      if (!q.source_question_id) continue;
      const agg = prevSummary.get(q.id)!;
      const yesTotal = agg.yes + agg.no;
      previousBySource.set(q.source_question_id, {
        average: agg.ratings.length ? round1(agg.ratings.reduce((s, x) => s + x, 0) / agg.ratings.length) : null,
        yesPercent: yesTotal ? Math.round((agg.yes / yesTotal) * 100) : null,
        nps: q.answer_type === "rating_0_10" ? npsScore(agg.ratings) : null,
      });
    }
  }

  const responsesByQuestion = new Map<string, typeof data.responses>();
  for (const r of data.responses) {
    if (!presentIds.has(r.attendee_id)) continue;
    responsesByQuestion.set(r.meeting_question_id, [...(responsesByQuestion.get(r.meeting_question_id) ?? []), r]);
  }

  let answeredCells = 0;
  const followUps: FollowUp[] = [];

  const questions: QuestionStats[] = data.questions.map((q) => {
    const type = q.answer_type as GbmAnswerType;
    const rows = (responsesByQuestion.get(q.id) ?? []).filter((r) => isAnswered(type, r) || !!r.remarks?.trim());
    const entries: AnswerEntry[] = rows
      .map((r) => {
        const a = attendeeById.get(r.attendee_id)!;
        return {
          attendeeId: r.attendee_id,
          name: a.full_name,
          team: a.team_label,
          rating: r.rating,
          yesNo: r.yes_no,
          text: r.text_answer,
          remarks: r.remarks,
        };
      })
      .sort((x, y) => x.team.localeCompare(y.team) || x.name.localeCompare(y.name));
    const answeredRows = rows.filter((r) => isAnswered(type, r));
    answeredCells += answeredRows.length;

    const ratings = answeredRows.map((r) => r.rating).filter((r): r is number => r !== null);
    const distribution = Array.from({ length: 11 }, (_, i) => ratings.filter((r) => r === i).length);
    const yesCount = answeredRows.filter((r) => r.yes_no === true).length;
    const noCount = answeredRows.filter((r) => r.yes_no === false).length;

    // Follow-ups: low ratings, NPS detractors, and "No" on questions flagged for it.
    for (const e of entries) {
      if (type === "rating_1_10" && e.rating !== null && e.rating <= 4) {
        followUps.push({ name: e.name, team: e.team, question: q.question_text, answer: `${e.rating}/10`, remarks: e.remarks });
      } else if (type === "rating_0_10" && e.rating !== null && e.rating <= 6) {
        followUps.push({ name: e.name, team: e.team, question: q.question_text, answer: `${e.rating}/10`, remarks: e.remarks });
      } else if (type === "yes_no" && q.flag_no && e.yesNo === false) {
        followUps.push({ name: e.name, team: e.team, question: q.question_text, answer: "No", remarks: e.remarks });
      }
    }

    return {
      id: q.id,
      sourceQuestionId: q.source_question_id,
      section: q.section,
      text: q.question_text,
      type,
      answered: answeredRows.length,
      average: ratings.length ? round1(ratings.reduce((s, x) => s + x, 0) / ratings.length) : null,
      min: ratings.length ? Math.min(...ratings) : null,
      max: ratings.length ? Math.max(...ratings) : null,
      distribution,
      nps: type === "rating_0_10" ? npsScore(ratings) : null,
      yesCount,
      noCount,
      yesPercent: yesCount + noCount ? Math.round((yesCount / (yesCount + noCount)) * 100) : null,
      entries,
      previous: q.source_question_id ? (previousBySource.get(q.source_question_id) ?? null) : null,
    };
  });

  const sections: GbmReport["sections"] = [];
  for (const q of questions) {
    const last = sections[sections.length - 1];
    if (last && last.section === q.section) last.questions.push(q);
    else sections.push({ section: q.section, questions: [q] });
  }

  // Per-team numbers for rating and yes/no questions.
  const teamNames = [...new Set(data.attendees.map((a) => a.team_label))].sort();
  const teams: TeamBreakdown[] = teamNames.map((team) => {
    const members = data.attendees.filter((a) => a.team_label === team);
    const presentMembers = new Set(members.filter((a) => a.is_present).map((a) => a.id));
    const values: Record<string, number | null> = {};
    for (const q of questions) {
      if (q.type === "text") continue;
      const rows = (responsesByQuestion.get(q.id) ?? []).filter((r) => presentMembers.has(r.attendee_id));
      if (q.type === "yes_no") {
        const yes = rows.filter((r) => r.yes_no === true).length;
        const no = rows.filter((r) => r.yes_no === false).length;
        values[q.id] = yes + no ? Math.round((yes / (yes + no)) * 100) : null;
      } else {
        const ratings = rows.map((r) => r.rating).filter((r): r is number => r !== null);
        values[q.id] = ratings.length ? round1(ratings.reduce((s, x) => s + x, 0) / ratings.length) : null;
      }
    }
    return { team, invited: members.length, present: presentMembers.size, values };
  });

  followUps.sort((a, b) => a.team.localeCompare(b.team) || a.name.localeCompare(b.name));

  return {
    invited: data.attendees.length,
    present: presentAttendees.length,
    attendancePercent: data.attendees.length ? Math.round((presentAttendees.length / data.attendees.length) * 100) : 0,
    absent: data.attendees
      .filter((a) => !a.is_present)
      .map((a) => ({ name: a.full_name, team: a.team_label, reason: a.absence_reason })),
    presentNames: presentAttendees.map((a) => ({ name: a.full_name, team: a.team_label })),
    questions,
    sections,
    teams,
    followUps,
    unanswered: presentAttendees.length * data.questions.length - answeredCells,
    hasPrevious: !!previous,
  };
}
