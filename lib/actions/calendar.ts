"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/guards";
import { logActivity } from "@/lib/activity-log";
import { createNotification } from "@/lib/notifications";
import { calendarEventFormSchema, SM_EVENT_VISIBILITIES, type CalendarEventFormValues } from "@/lib/validation/calendar";
import { getEffectiveTribeLeaderIds, getSessionTargets } from "@/lib/pdp-tribes/access";
import type { CurrentUser } from "@/lib/auth/session";
import { parseOrThrow } from "@/lib/validation/parse";

const EVENT_CREATOR_ROLES: readonly string[] = [
  "administrator",
  "pm_manager",
  "lcp",
  "vice_president",
  "senior_manager",
];

// A PDP session can only be scheduled by a PDP manager or a responsible of
// that category/subcategory (RLS enforces the same); other visibilities keep
// the old rule that Senior Managers only share with themselves or their team.
async function assertVisibilityAllowed(actor: CurrentUser, parsed: CalendarEventFormValues) {
  if (parsed.visibility === "pdp_tribe") {
    const targets = await getSessionTargets(createAdminClient(), actor);
    const ok = parsed.pdp_category_id
      ? targets.some((t) => t.kind === "category" && t.id === parsed.pdp_category_id)
      : targets.some((t) => t.kind === "subcategory" && t.id === parsed.pdp_subcategory_id);
    if (!ok) throw new Error("You can only schedule sessions for tribes you're responsible for.");
    return;
  }
  if (actor.role === "senior_manager" && !SM_EVENT_VISIBILITIES.includes(parsed.visibility)) {
    throw new Error("Senior Managers can only share events with themselves or their own team.");
  }
}

// Everyone a PDP session is for: the enrolled Junior Managers (those with a
// login) and the responsibles — of one subcategory, or of a whole category
// (its own responsibles and every subcategory's).
async function tribeAudienceUserIds(target: { categoryId?: string | null; subcategoryId?: string | null }): Promise<string[]> {
  const admin = createAdminClient();
  let subIds: string[];
  let leaderIds: string[];
  if (target.subcategoryId) {
    const { data: sub } = await admin.from("pdp_subcategories").select("category_id").eq("id", target.subcategoryId).maybeSingle();
    subIds = [target.subcategoryId];
    leaderIds = await getEffectiveTribeLeaderIds(admin, target.subcategoryId, sub?.category_id);
  } else if (target.categoryId) {
    const [{ data: subs }, { data: catLeaders }] = await Promise.all([
      admin.from("pdp_subcategories").select("id").eq("category_id", target.categoryId),
      admin.from("pdp_category_tribe_leaders").select("user_id").eq("category_id", target.categoryId),
    ]);
    subIds = (subs ?? []).map((s) => s.id);
    const { data: subLeaders } =
      subIds.length > 0
        ? await admin.from("pdp_subcategory_tribe_leaders").select("user_id").in("subcategory_id", subIds)
        : { data: [] as { user_id: string }[] };
    leaderIds = [...(catLeaders ?? []), ...(subLeaders ?? [])].map((l) => l.user_id);
  } else {
    return [];
  }
  const { data: enrollments } =
    subIds.length > 0
      ? await admin.from("pdp_enrollments").select("team_member_id").in("subcategory_id", subIds).neq("status", "withdrawn")
      : { data: [] as { team_member_id: string }[] };
  const memberIds = (enrollments ?? []).map((e) => e.team_member_id);
  const { data: jmUsers } =
    memberIds.length > 0
      ? await admin.from("users").select("id").in("team_member_id", memberIds).eq("is_active", true)
      : { data: [] as { id: string }[] };
  return [...new Set([...(jmUsers ?? []).map((u) => u.id), ...leaderIds])];
}

export async function createCalendarEvent(values: unknown) {
  const actor = await requireUser();
  if (!EVENT_CREATOR_ROLES.includes(actor.role)) {
    throw new Error("You don't have permission to add calendar events.");
  }
  const parsed = parseOrThrow(calendarEventFormSchema, values);
  await assertVisibilityAllowed(actor, parsed);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("calendar_events")
    .insert({
      title: parsed.title,
      description: parsed.description || null,
      mode: parsed.mode,
      location_detail: parsed.location_detail || null,
      event_date: parsed.event_date,
      event_time: parsed.event_time || null,
      visibility: parsed.visibility,
      pdp_category_id: parsed.visibility === "pdp_tribe" ? parsed.pdp_category_id || null : null,
      pdp_subcategory_id: parsed.visibility === "pdp_tribe" ? parsed.pdp_subcategory_id || null : null,
      remind_before_minutes: parsed.remind_before_minutes,
      form_link: parsed.form_link || null,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  // Let the tribe know there's a new session to RSVP to.
  if (data.visibility === "pdp_tribe") {
    const recipients = (
      await tribeAudienceUserIds({ categoryId: data.pdp_category_id, subcategoryId: data.pdp_subcategory_id })
    ).filter((id) => id !== actor.id);
    await Promise.all(
      recipients.map((id) =>
        createNotification({
          recipientUserId: id,
          title: `New PDP session: ${data.title}`,
          body: `${data.event_date}${data.event_time ? ` at ${data.event_time}` : ""} — RSVP in the calendar`,
          linkUrl: `/calendar/${data.id}/rsvp`,
        }),
      ),
    );
  }

  if (parsed.questions && parsed.questions.length > 0) {
    const { error: questionsError } = await supabase.from("event_questions").insert(
      parsed.questions.map((question_text, i) => ({
        calendar_event_id: data.id,
        question_text,
        question_order: i,
      })),
    );
    if (questionsError) throw new Error(questionsError.message);
  }

  await logActivity({
    actor,
    module: "calendar_events",
    recordId: data.id,
    action: "create",
    newValue: data,
  });

  revalidatePath("/calendar");
  return data;
}

export async function updateCalendarEvent(id: string, values: unknown) {
  const actor = await requireUser();
  const parsed = parseOrThrow(calendarEventFormSchema, values);
  await assertVisibilityAllowed(actor, parsed);

  const supabase = await createClient();
  const { data: before } = await supabase.from("calendar_events").select("*").eq("id", id).single();
  if (!before) throw new Error("Event not found");

  const { data, error } = await supabase
    .from("calendar_events")
    .update({
      title: parsed.title,
      description: parsed.description || null,
      mode: parsed.mode,
      location_detail: parsed.location_detail || null,
      event_date: parsed.event_date,
      event_time: parsed.event_time || null,
      visibility: parsed.visibility,
      pdp_category_id: parsed.visibility === "pdp_tribe" ? parsed.pdp_category_id || null : null,
      pdp_subcategory_id: parsed.visibility === "pdp_tribe" ? parsed.pdp_subcategory_id || null : null,
      remind_before_minutes: parsed.remind_before_minutes,
      form_link: parsed.form_link || null,
    })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "calendar_events",
    recordId: id,
    action: "update",
    previousValue: before,
    newValue: data,
  });

  revalidatePath("/calendar");
  return data;
}

export async function deleteCalendarEvent(id: string) {
  const actor = await requireUser();

  const supabase = await createClient();
  const { data: before } = await supabase.from("calendar_events").select("*").eq("id", id).single();
  if (!before) throw new Error("Event not found");

  const { error } = await supabase.from("calendar_events").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await logActivity({
    actor,
    module: "calendar_events",
    recordId: id,
    action: "delete",
    previousValue: before,
  });

  revalidatePath("/calendar");
}

// Manually fans out an in-app notification to everyone currently able to
// see this event — there's no scheduled/cron delivery yet, so this is a
// "notify now" button rather than a real timed reminder.
export async function sendCalendarEventReminder(id: string) {
  const actor = await requireUser();

  const supabase = await createClient();
  const { data: event } = await supabase.from("calendar_events").select("*").eq("id", id).single();
  if (!event) throw new Error("Event not found");

  const admin = createAdminClient();
  let recipientsQuery = admin.from("users").select("id").eq("is_active", true).neq("id", actor.id);

  if (event.visibility === "pdp_tribe") {
    const ids = (
      await tribeAudienceUserIds({ categoryId: event.pdp_category_id, subcategoryId: event.pdp_subcategory_id })
    ).filter((uid) => uid !== actor.id);
    recipientsQuery = recipientsQuery.in("id", ids.length > 0 ? ids : ["00000000-0000-0000-0000-000000000000"]);
  } else if (event.visibility === "only_me") {
    recipientsQuery = recipientsQuery.eq("id", event.created_by ?? actor.id);
  } else if (event.visibility === "leadership") {
    recipientsQuery = recipientsQuery.in("role", ["administrator", "pm_manager", "lcp", "vice_president"]);
  } else if (event.visibility === "senior_managers" || event.visibility === "junior_managers") {
    recipientsQuery = recipientsQuery.eq("role", "senior_manager");
  }
  // all_departments / everyone: no extra filter — every active user.

  const { data: recipients } = await recipientsQuery;

  await Promise.all(
    (recipients ?? []).map((r) =>
      createNotification({
        recipientUserId: r.id,
        title: `Reminder: ${event.title}`,
        body: `${event.event_date}${event.event_time ? ` at ${event.event_time}` : ""}`,
        linkUrl: event.visibility === "pdp_tribe" ? `/calendar/${event.id}/rsvp` : "/calendar",
      }),
    ),
  );

  return { notified: recipients?.length ?? 0 };
}
