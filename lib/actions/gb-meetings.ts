"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireOrgManager } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { parseOrThrow } from "@/lib/validation/parse";
import { isGbAiSummaryEnabled, loadGbMeeting } from "@/lib/gb-meetings/data";
import { buildGbmReport } from "@/lib/gb-meetings/report";
import { generateGbmAiSummary, GbmSummaryError, GBM_SUMMARY_MODEL, hasSomethingToSummarise } from "@/lib/gb-meetings/ai-summary";
import type { Json } from "@/lib/types/database.types";
import {
  gbmMeetingFormSchema,
  gbmMeetingDetailsSchema,
  gbmAttendanceSchema,
  gbmResponseSchema,
  gbmQuestionFormSchema,
  ratingRange,
} from "@/lib/validation/gb-meetings";

// GB Meetings are org-manager only end to end (RLS: app.is_org_manager()),
// since members' answers are about their TLs and wellbeing.

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function getMeetingOrThrow(supabase: Supabase, meetingId: string) {
  const { data } = await supabase.from("gbm_meetings").select("*").eq("id", meetingId).single();
  if (!data) throw new Error("Meeting not found");
  return data;
}

function assertDraft(meeting: { status: string }) {
  if (meeting.status !== "draft") throw new Error("This meeting's report has been generated. Reopen it to make changes.");
}

// Active Junior Managers currently in the department's active teams, with
// their team at this moment (snapshotted onto the attendee row).
async function departmentJuniorManagers(supabase: Supabase, departmentId: string) {
  const { data, error } = await supabase
    .from("team_members")
    .select("id, team_id, team:teams!inner(id, department_id, is_active)")
    .eq("is_active", true)
    .eq("team.department_id", departmentId)
    .eq("team.is_active", true);
  if (error) throw new Error(error.message);
  return (data ?? []).map((m) => ({ team_member_id: m.id, team_id: m.team_id }));
}

function revalidateMeeting(meetingId: string) {
  revalidatePath("/gb-meetings");
  revalidatePath(`/gb-meetings/${meetingId}`);
  revalidatePath(`/gb-meetings/${meetingId}/responses`);
  revalidatePath(`/gb-meetings/${meetingId}/report`);
}

export async function createGbMeeting(values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(gbmMeetingFormSchema, values);
  const supabase = await createClient();

  const { data: questions, error: questionsError } = await supabase
    .from("gbm_questions")
    .select("*")
    .eq("is_active", true)
    .order("question_order");
  if (questionsError) throw new Error(questionsError.message);
  if (!questions || questions.length === 0) throw new Error("Add at least one active question to the question bank first.");

  const members = await departmentJuniorManagers(supabase, parsed.department_id);

  const { data: meeting, error } = await supabase
    .from("gbm_meetings")
    .insert({
      department_id: parsed.department_id,
      held_on: parsed.held_on,
      title: parsed.title || null,
      notes: parsed.notes || null,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  // Snapshot the question bank and the department's JMs onto the meeting.
  // If either insert fails, remove the half-created meeting (cascades).
  try {
    const { error: qError } = await supabase.from("gbm_meeting_questions").insert(
      questions.map((q) => ({
        meeting_id: meeting.id,
        source_question_id: q.id,
        section: q.section,
        question_text: q.question_text,
        answer_type: q.answer_type,
        flag_no: q.flag_no,
        question_order: q.question_order,
      })),
    );
    if (qError) throw new Error(qError.message);
    if (members.length > 0) {
      const { error: aError } = await supabase
        .from("gbm_attendees")
        .insert(members.map((m) => ({ meeting_id: meeting.id, ...m })));
      if (aError) throw new Error(aError.message);
    }
  } catch (e) {
    await supabase.from("gbm_meetings").delete().eq("id", meeting.id);
    throw e;
  }

  await logActivity({ actor, module: "gb_meetings", recordId: meeting.id, action: "create", newValue: meeting });
  revalidatePath("/gb-meetings");
  return meeting;
}

export async function updateGbMeetingDetails(meetingId: string, values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(gbmMeetingDetailsSchema, values);
  const supabase = await createClient();
  const before = await getMeetingOrThrow(supabase, meetingId);

  const { data, error } = await supabase
    .from("gbm_meetings")
    .update({
      held_on: parsed.held_on,
      title: parsed.title || null,
      notes: parsed.notes || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", meetingId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "gb_meetings", recordId: meetingId, action: "update", previousValue: before, newValue: data });
  revalidateMeeting(meetingId);
  return data;
}

export async function deleteGbMeeting(meetingId: string) {
  const actor = await requireOrgManager();
  const supabase = await createClient();
  const before = await getMeetingOrThrow(supabase, meetingId);

  const { error } = await supabase.from("gbm_meetings").delete().eq("id", meetingId);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "gb_meetings", recordId: meetingId, action: "delete", previousValue: before });
  revalidatePath("/gb-meetings");
}

// Adds any JM who joined the department after the meeting was created.
export async function syncGbAttendees(meetingId: string) {
  const actor = await requireOrgManager();
  const supabase = await createClient();
  const meeting = await getMeetingOrThrow(supabase, meetingId);
  assertDraft(meeting);

  const members = await departmentJuniorManagers(supabase, meeting.department_id);
  const { data: existing } = await supabase.from("gbm_attendees").select("team_member_id").eq("meeting_id", meetingId);
  const existingIds = new Set((existing ?? []).map((a) => a.team_member_id));
  const missing = members.filter((m) => !existingIds.has(m.team_member_id));
  if (missing.length > 0) {
    const { error } = await supabase.from("gbm_attendees").insert(missing.map((m) => ({ meeting_id: meetingId, ...m })));
    if (error) throw new Error(error.message);
    await logActivity({
      actor,
      module: "gb_meetings",
      recordId: meetingId,
      action: "update",
      newValue: { added_attendees: missing.map((m) => m.team_member_id) },
    });
  }
  revalidateMeeting(meetingId);
  return missing.length;
}

export async function saveGbAttendance(values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(gbmAttendanceSchema, values);
  const supabase = await createClient();
  const meeting = await getMeetingOrThrow(supabase, parsed.meeting_id);
  assertDraft(meeting);

  const { data: attendees } = await supabase.from("gbm_attendees").select("id").eq("meeting_id", parsed.meeting_id);
  const valid = new Set((attendees ?? []).map((a) => a.id));
  if (parsed.entries.some((e) => !valid.has(e.attendee_id))) throw new Error("Attendee not part of this meeting");

  for (const e of parsed.entries) {
    const { error } = await supabase
      .from("gbm_attendees")
      .update({ is_present: e.is_present, absence_reason: e.is_present ? null : e.absence_reason || null })
      .eq("id", e.attendee_id)
      .eq("meeting_id", parsed.meeting_id);
    if (error) throw new Error(error.message);
  }

  await logActivity({
    actor,
    module: "gb_meetings",
    recordId: parsed.meeting_id,
    action: "update",
    newValue: { present: parsed.entries.filter((e) => e.is_present).length, total: parsed.entries.length },
  });
  revalidateMeeting(parsed.meeting_id);
}

// Saves one answer cell (autosaved from the responses page). Deliberately
// not activity-logged per cell — a single GBM is hundreds of cells; the
// meeting's create/finalize/reopen entries are the audit trail.
export async function saveGbResponse(values: unknown) {
  await requireOrgManager();
  const parsed = parseOrThrow(gbmResponseSchema, values);
  const supabase = await createClient();
  const meeting = await getMeetingOrThrow(supabase, parsed.meeting_id);
  assertDraft(meeting);

  const [{ data: question }, { data: attendee }] = await Promise.all([
    supabase
      .from("gbm_meeting_questions")
      .select("id, answer_type")
      .eq("id", parsed.meeting_question_id)
      .eq("meeting_id", parsed.meeting_id)
      .single(),
    supabase
      .from("gbm_attendees")
      .select("id, is_present")
      .eq("id", parsed.attendee_id)
      .eq("meeting_id", parsed.meeting_id)
      .single(),
  ]);
  if (!question || !attendee) throw new Error("Question or attendee not part of this meeting");
  if (!attendee.is_present) throw new Error("Only members marked present can have answers");

  const range = ratingRange(question.answer_type);
  const rating = range ? parsed.rating : null;
  if (rating !== null && range && (rating < range[0] || rating > range[1])) {
    throw new Error(`Rating must be between ${range[0]} and ${range[1]}`);
  }
  const yesNo = question.answer_type === "yes_no" ? parsed.yes_no : null;
  const text = question.answer_type === "text" ? parsed.text_answer?.trim() || null : null;
  const remarks = parsed.remarks?.trim() || null;

  const { error } = await supabase.from("gbm_responses").upsert(
    {
      meeting_id: parsed.meeting_id,
      attendee_id: parsed.attendee_id,
      meeting_question_id: parsed.meeting_question_id,
      rating,
      yes_no: yesNo,
      text_answer: text,
      remarks,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "attendee_id,meeting_question_id" },
  );
  if (error) throw new Error(error.message);
}

// Empty answer cells among members marked present, for the "Give report"
// confirmation.
export async function countGbUnanswered(meetingId: string) {
  await requireOrgManager();
  const data = await loadGbMeeting(meetingId);
  if (!data) throw new Error("Meeting not found");
  return buildGbmReport(data, null).unanswered;
}

export async function finalizeGbMeeting(meetingId: string) {
  const actor = await requireOrgManager();
  const supabase = await createClient();
  const before = await getMeetingOrThrow(supabase, meetingId);
  assertDraft(before);

  const { count } = await supabase
    .from("gbm_attendees")
    .select("id", { count: "exact", head: true })
    .eq("meeting_id", meetingId)
    .eq("is_present", true);
  if (!count) throw new Error("Mark at least one member present before generating the report.");

  const { data, error } = await supabase
    .from("gbm_meetings")
    .update({ status: "finalized", finalized_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", meetingId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "gb_meetings", recordId: meetingId, action: "finalize", previousValue: before, newValue: data });
  revalidateMeeting(meetingId);
  return data;
}

export async function reopenGbMeeting(meetingId: string) {
  const actor = await requireOrgManager();
  const supabase = await createClient();
  const before = await getMeetingOrThrow(supabase, meetingId);

  const { data, error } = await supabase
    .from("gbm_meetings")
    .update({ status: "draft", finalized_at: null, updated_at: new Date().toISOString() })
    .eq("id", meetingId)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "gb_meetings", recordId: meetingId, action: "reopen", previousValue: before, newValue: data });
  revalidateMeeting(meetingId);
  return data;
}

// ---------- Question bank ----------

export async function createGbQuestion(values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(gbmQuestionFormSchema, values);
  const supabase = await createClient();

  const { data: last } = await supabase
    .from("gbm_questions")
    .select("question_order")
    .order("question_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data, error } = await supabase
    .from("gbm_questions")
    .insert({ ...parsed, question_order: (last?.question_order ?? 0) + 10 })
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "gbm_questions", recordId: data.id, action: "create", newValue: data });
  revalidatePath("/gb-meetings/questions");
  return data;
}

export async function updateGbQuestion(id: string, values: unknown) {
  const actor = await requireOrgManager();
  const parsed = parseOrThrow(gbmQuestionFormSchema, values);
  const supabase = await createClient();
  const { data: before } = await supabase.from("gbm_questions").select("*").eq("id", id).single();
  if (!before) throw new Error("Question not found");

  const { data, error } = await supabase
    .from("gbm_questions")
    .update({ ...parsed, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "gbm_questions", recordId: id, action: "update", previousValue: before, newValue: data });
  revalidatePath("/gb-meetings/questions");
  return data;
}

export async function setGbQuestionActive(id: string, isActive: boolean) {
  const actor = await requireOrgManager();
  const supabase = await createClient();
  const { data: before } = await supabase.from("gbm_questions").select("*").eq("id", id).single();
  if (!before) throw new Error("Question not found");

  const { data, error } = await supabase
    .from("gbm_questions")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "gbm_questions", recordId: id, action: "update", previousValue: before, newValue: data });
  revalidatePath("/gb-meetings/questions");
}

// Swaps a question's position with its neighbour above/below.
export async function moveGbQuestion(id: string, direction: "up" | "down") {
  const actor = await requireOrgManager();
  const supabase = await createClient();
  const { data: questions } = await supabase.from("gbm_questions").select("id, question_order").order("question_order");
  const list = questions ?? [];
  const index = list.findIndex((q) => q.id === id);
  const otherIndex = direction === "up" ? index - 1 : index + 1;
  if (index === -1 || otherIndex < 0 || otherIndex >= list.length) return;
  const a = list[index];
  const b = list[otherIndex];

  const { error: e1 } = await supabase.from("gbm_questions").update({ question_order: b.question_order }).eq("id", a.id);
  if (e1) throw new Error(e1.message);
  const { error: e2 } = await supabase.from("gbm_questions").update({ question_order: a.question_order }).eq("id", b.id);
  if (e2) throw new Error(e2.message);

  await logActivity({ actor, module: "gbm_questions", recordId: id, action: "update", newValue: { moved: direction } });
  revalidatePath("/gb-meetings/questions");
}

// Past meetings keep their own copy of the question, so deleting from the
// bank never touches an existing report.
export async function deleteGbQuestion(id: string) {
  const actor = await requireOrgManager();
  const supabase = await createClient();
  const { data: before } = await supabase.from("gbm_questions").select("*").eq("id", id).single();
  if (!before) throw new Error("Question not found");

  const { error } = await supabase.from("gbm_questions").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "gbm_questions", recordId: id, action: "delete", previousValue: before });
  revalidatePath("/gb-meetings/questions");
}

// ---------- AI summary ----------

// Generates (or regenerates) the AI summary of the meeting's remarks and
// text answers and stores it on the meeting. Org managers only, like the
// rest of GB Meetings.
export async function generateGbAiSummary(meetingId: string) {
  const actor = await requireOrgManager();
  if (!(await isGbAiSummaryEnabled())) throw new Error("AI summaries are turned off in GB Meetings settings.");
  const data = await loadGbMeeting(meetingId);
  if (!data) throw new Error("Meeting not found");

  const report = buildGbmReport(data, null);
  if (!hasSomethingToSummarise(report)) {
    throw new Error("There are no remarks or text answers to summarise yet.");
  }

  let summary;
  try {
    summary = await generateGbmAiSummary(report, data.departmentName);
  } catch (e) {
    // Surface our own readable errors; anything else stays generic.
    if (e instanceof GbmSummaryError) throw new Error(e.message);
    console.error("[gb-meetings] AI summary failed", e);
    throw new Error("Couldn't generate the summary. Try again.");
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("gbm_meetings")
    .update({
      ai_summary: summary as Json,
      ai_summary_generated_at: new Date().toISOString(),
      ai_summary_model: GBM_SUMMARY_MODEL,
    })
    .eq("id", meetingId);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "gb_meetings",
    recordId: meetingId,
    action: "ai_summary",
    newValue: { model: GBM_SUMMARY_MODEL },
  });
  revalidatePath(`/gb-meetings/${meetingId}/report`);
}

export async function setGbAiSummaryEnabled(enabled: boolean) {
  const actor = await requireOrgManager();
  if (typeof enabled !== "boolean") throw new Error("Invalid value");
  const supabase = await createClient();
  const { data: before } = await supabase.from("gbm_settings").select("*").eq("id", 1).single();
  const { data, error } = await supabase
    .from("gbm_settings")
    .update({ ai_summary_enabled: enabled, updated_by: actor.id, updated_at: new Date().toISOString() })
    .eq("id", 1)
    .select()
    .single();
  if (error) throw new Error(error.message);

  await logActivity({ actor, module: "gbm_settings", action: "update", previousValue: before, newValue: data });
  revalidatePath("/gb-meetings", "layout");
  return data;
}
