import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database.types";
import { type AuditModuleKey } from "@/lib/audit-modules";
import { shiftPeriod } from "@/lib/period";
import { createAdminClient } from "@/lib/supabase/admin";

export { AUDIT_MODULE_KEYS, AUDIT_MODULE_LABELS, AUDIT_MODULE_LINKS } from "@/lib/audit-modules";
export type { AuditModuleKey } from "@/lib/audit-modules";

type SB = SupabaseClient<Database>;

const normalizeEngagementType = (t: string) => t.trim().toLowerCase();

// Names of the Team Leader's active Junior Managers (their "GB") who haven't
// picked a PDP Tribe slot yet. A withdrawn enrollment doesn't count as a pick.
// Reads enrollments with the service-role client: a Senior Manager's own
// access only covers subcategories they lead, so it can't see what their
// Junior Managers picked elsewhere. Scoped strictly to this team's members.
export async function getGbWithoutPdpSlot(supabase: SB, teamLeaderId: string): Promise<string[]> {
  const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", teamLeaderId).maybeSingle();
  if (!team) return [];
  const { data: members } = await supabase
    .from("team_members")
    .select("id, full_name")
    .eq("team_id", team.id)
    .eq("is_active", true)
    .order("full_name");
  if (!members || members.length === 0) return [];

  const { data: enrollments } = await createAdminClient()
    .from("pdp_enrollments")
    .select("team_member_id")
    .in(
      "team_member_id",
      members.map((m) => m.id),
    )
    .neq("status", "withdrawn");
  const picked = new Set((enrollments ?? []).map((e) => e.team_member_id));
  return members.filter((m) => !picked.has(m.id)).map((m) => m.full_name);
}

// A Team Leader's deadline for a cycle: their extension if they have one,
// otherwise the cycle's own deadline.
export async function getTeamDeadline(
  supabase: SB,
  cycle: { id: string; submission_deadline: string },
  teamLeaderId: string,
): Promise<string> {
  const { data } = await supabase
    .from("audit_deadline_extensions")
    .select("extended_deadline")
    .eq("audit_cycle_id", cycle.id)
    .eq("team_leader_id", teamLeaderId)
    .maybeSingle();
  return data?.extended_deadline ?? cycle.submission_deadline;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// PostgREST filter for R&R entries that count towards a Team Leader's audit:
// awards to their Junior Managers, or points they claimed for themselves.
export function rnrSubjectFilter(memberIds: string[], teamLeaderId: string): string {
  const own = `and(user_id.eq.${teamLeaderId},awarded_by.eq.${teamLeaderId})`;
  return memberIds.length > 0 ? `team_member_id.in.(${memberIds.join(",")}),${own}` : own;
}

// ISO instant -> [date, time] as India wall-clock, to compare against a
// meeting's meeting_date/meeting_time.
function istParts(iso: string): [string, string] {
  const ist = new Date(new Date(iso).getTime() + IST_OFFSET_MS).toISOString();
  return [ist.slice(0, 10), ist.slice(11, 19)];
}

// The Team Leader's deadline for the audit cycle before this one (the
// latest cycle with an earlier period), or null if there isn't one.
async function previousCycleDeadline(supabase: SB, period: string, teamLeaderId: string): Promise<string | null> {
  const { data: prev } = await supabase
    .from("audit_cycles")
    .select("id, submission_deadline")
    .lt("period", period)
    .order("period", { ascending: false })
    .order("submission_deadline", { ascending: false })
    .limit(1)
    .maybeSingle();
  return prev ? getTeamDeadline(supabase, prev, teamLeaderId) : null;
}

// The team's engagement meetings that count for an audit cycle: those after
// the team's deadline for the previous cycle, up to and including its
// deadline for this one (India time), so every meeting counts towards
// exactly one audit and moving either deadline moves the window with it. On
// a deadline day a meeting belongs to the cycle whose deadline it falls on
// or before; one with no recorded time counts as on or before. With no
// previous cycle the window starts at the cycle's month; without a deadline
// it ends with the month.
export async function cycleMeetings(supabase: SB, teamId: string, teamLeaderId: string, period: string, deadline?: string) {
  const prevDeadline = await previousCycleDeadline(supabase, period, teamLeaderId);
  const [firstDate, afterTime] = prevDeadline ? istParts(prevDeadline) : [period, null];
  const query = supabase
    .from("engagement_meetings")
    .select("engagement_type, meeting_date, meeting_time, agenda, qualitative_feedback, updated_at")
    .eq("team_id", teamId)
    .gte("meeting_date", firstDate);
  const afterStart = (m: { meeting_date: string; meeting_time: string | null }) =>
    afterTime === null || m.meeting_date > firstDate || (!!m.meeting_time && m.meeting_time > afterTime);
  if (!deadline) {
    const { data } = await query.lt("meeting_date", shiftPeriod(period, 1));
    return (data ?? []).filter(afterStart);
  }
  const [lastDate, lastTime] = istParts(deadline);
  const { data } = await query.lte("meeting_date", lastDate);
  return (data ?? []).filter(
    (m) => afterStart(m) && (m.meeting_date < lastDate || !m.meeting_time || m.meeting_time <= lastTime),
  );
}

// Which of the compulsory engagement types the Team Leader's team hasn't
// logged a meeting of in the cycle's window (see cycleMeetings). Types are
// compared case-insensitively since an engagement's type can also be free
// text.
export async function getMissingEngagementTypes(
  supabase: SB,
  teamLeaderId: string,
  period: string,
  requiredTypes: string[],
  deadline?: string,
): Promise<string[]> {
  if (requiredTypes.length === 0) return [];
  const { data: team } = await supabase.from("teams").select("id").eq("team_leader_id", teamLeaderId).maybeSingle();
  if (!team) return requiredTypes;

  const meetings = await cycleMeetings(supabase, team.id, teamLeaderId, period, deadline);
  const logged = new Set(meetings.map((m) => normalizeEngagementType(m.engagement_type ?? "")));
  return requiredTypes.filter((t) => !logged.has(normalizeEngagementType(t)));
}

// Checks whether a Team Leader has filled in a given module for the audit
// cycle's period, by reading straight from that module's own table — the
// audit never copies module data into itself. `requiredEngagementTypes`
// only matters for the engagement module: when set, each listed type must
// have been logged too, not just any meeting. `deadline` (the team's
// deadline, see getTeamDeadline) is where the engagement window ends.
export async function isModuleComplete(
  supabase: SB,
  moduleKey: AuditModuleKey,
  teamLeaderId: string,
  period: string,
  requiredEngagementTypes: string[] = [],
  deadline?: string,
): Promise<boolean> {
  const { data: team } = await supabase
    .from("teams")
    .select("id, department_id")
    .eq("team_leader_id", teamLeaderId)
    .maybeSingle();

  const { data: members } = team
    ? await supabase.from("team_members").select("id").eq("team_id", team.id).eq("is_active", true)
    : { data: [] as { id: string }[] };
  const memberIds = (members ?? []).map((m) => m.id);

  switch (moduleKey) {
    case "personal_details": {
      const { count } = await supabase
        .from("personal_details")
        .select("id", { count: "exact", head: true })
        .eq("user_id", teamLeaderId);
      return (count ?? 0) > 0;
    }
    case "personal_pdp": {
      const { count } = await supabase
        .from("personal_pdps")
        .select("id", { count: "exact", head: true })
        .eq("user_id", teamLeaderId)
        .eq("is_active", true);
      return (count ?? 0) > 0;
    }
    case "membership_status": {
      if (memberIds.length === 0) return false;
      const { count } = await supabase
        .from("membership_status")
        .select("id", { count: "exact", head: true })
        .in("team_member_id", memberIds)
        .eq("period", period);
      return (count ?? 0) >= memberIds.length;
    }
    case "leadership": {
      if (memberIds.length === 0) return false;
      const { count } = await supabase
        .from("leadership_tracking")
        .select("id", { count: "exact", head: true })
        .in("team_member_id", memberIds)
        .eq("period", period);
      return (count ?? 0) >= memberIds.length;
    }
    case "lec_implementation": {
      if (!team) return false;
      const { data: phases } = await supabase
        .from("lec_phases")
        .select("id")
        .eq("department_id", team.department_id)
        .eq("is_active", true);
      if (!phases || phases.length === 0) return true;
      const { count } = await supabase
        .from("lec_implementation")
        .select("id", { count: "exact", head: true })
        .eq("team_id", team.id)
        .eq("is_completed", true);
      return (count ?? 0) >= phases.length;
    }
    case "ixp": {
      if (memberIds.length === 0) return false;
      const { count } = await supabase
        .from("ixp_tracking")
        .select("id", { count: "exact", head: true })
        .in("team_member_id", memberIds);
      return (count ?? 0) >= memberIds.length;
    }
    case "attendance": {
      if (memberIds.length === 0) return false;
      const { count } = await supabase
        .from("attendance")
        .select("id", { count: "exact", head: true })
        .in("team_member_id", memberIds)
        .gte("event_date", period);
      return (count ?? 0) > 0;
    }
    case "team_building": {
      if (!team) return false;
      const { count } = await supabase
        .from("team_building")
        .select("id", { count: "exact", head: true })
        .eq("team_id", team.id);
      return (count ?? 0) > 0;
    }
    case "team_pdp": {
      if (memberIds.length === 0) return false;
      const { data: pdps } = await supabase
        .from("team_pdps")
        .select("team_member_id")
        .in("team_member_id", memberIds)
        .eq("is_active", true);
      const coveredMembers = new Set((pdps ?? []).map((p) => p.team_member_id));
      return memberIds.every((id) => coveredMembers.has(id));
    }
    case "performance": {
      if (memberIds.length === 0) return false;
      // The Performance page has two things a Team Leader fills in: Target vs
      // Achieved numbers and Weekly Tasks. Either counts as having filled it
      // in for the cycle (the review shows which one was actually used).
      const { count: tvaCount } = await supabase
        .from("performance_records")
        .select("id", { count: "exact", head: true })
        .in("team_member_id", memberIds)
        .gte("week_start_date", period);
      if ((tvaCount ?? 0) > 0) return true;
      const { count: taskCount } = await supabase
        .from("weekly_tasks")
        .select("id", { count: "exact", head: true })
        .in("team_member_id", memberIds)
        .gte("week_start_date", period);
      return (taskCount ?? 0) > 0;
    }
    case "engagement": {
      if (!team) return false;
      if ((await cycleMeetings(supabase, team.id, teamLeaderId, period, deadline)).length === 0) return false;
      const missing = await getMissingEngagementTypes(supabase, teamLeaderId, period, requiredEngagementTypes, deadline);
      return missing.length === 0;
    }
    case "gcp": {
      const { count } = await supabase
        .from("gcp_entries")
        .select("id", { count: "exact", head: true })
        .eq("submitted_by", teamLeaderId)
        .eq("is_active", true)
        .gte("gcp_date", period);
      return (count ?? 0) > 0;
    }
    case "pdp_tribes": {
      // Every active Junior Manager under the Team Leader must hold a slot.
      return (await getGbWithoutPdpSlot(supabase, teamLeaderId)).length === 0;
    }
    case "rnr": {
      // "Marked" = the Team Leader has awarded R&R points to at least one of
      // their Junior Managers for this month, or claimed points of their own.
      // Rejected entries don't count — they have to be redone — while pending
      // ones do (approval is the org managers' step, not the Team Leader's).
      const { count } = await supabase
        .from("reward_entries")
        .select("id", { count: "exact", head: true })
        .or(rnrSubjectFilter(memberIds, teamLeaderId))
        .eq("period", period)
        .in("status", ["pending", "approved"]);
      return (count ?? 0) > 0;
    }
  }
}

export async function getModuleCompletionMap(
  supabase: SB,
  moduleKeys: AuditModuleKey[],
  teamLeaderId: string,
  period: string,
  requiredEngagementTypes: string[] = [],
  deadline?: string,
): Promise<Record<string, boolean>> {
  const entries = await Promise.all(
    moduleKeys.map(
      async (key) =>
        [key, await isModuleComplete(supabase, key, teamLeaderId, period, requiredEngagementTypes, deadline)] as const,
    ),
  );
  return Object.fromEntries(entries);
}

// Latest updated_at across a module's rows for this Team Leader (scoped to
// the audit cycle's period where the module is period-versioned), so a
// reviewer can see when each requested page was last touched without
// opening it. Returns null when the module has no rows yet.
export async function getModuleLastUpdated(
  supabase: SB,
  moduleKeys: AuditModuleKey[],
  teamLeaderId: string,
  period: string,
): Promise<Record<string, string | null>> {
  const { data: team } = await supabase
    .from("teams")
    .select("id, department_id")
    .eq("team_leader_id", teamLeaderId)
    .maybeSingle();

  const { data: members } = team
    ? await supabase.from("team_members").select("id").eq("team_id", team.id).eq("is_active", true)
    : { data: [] as { id: string }[] };
  const memberIds = (members ?? []).map((m) => m.id);

  async function latest(
    table: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    build: (q: any) => any,
  ): Promise<string | null> {
    const base = supabase
      .from(table as never)
      .select("updated_at")
      .order("updated_at", { ascending: false })
      .limit(1);
    const { data } = await build(base);
    const row = (data as { updated_at: string }[] | null)?.[0];
    return row?.updated_at ?? null;
  }

  const entries = await Promise.all(
    moduleKeys.map(async (key) => {
      switch (key) {
        case "personal_details":
          return [key, await latest("personal_details", (q) => q.eq("user_id", teamLeaderId))] as const;
        case "personal_pdp":
          return [key, await latest("personal_pdps", (q) => q.eq("user_id", teamLeaderId).eq("is_active", true))] as const;
        case "membership_status":
          if (memberIds.length === 0) return [key, null] as const;
          return [
            key,
            await latest("membership_status", (q) => q.in("team_member_id", memberIds).eq("period", period)),
          ] as const;
        case "leadership":
          if (memberIds.length === 0) return [key, null] as const;
          return [
            key,
            await latest("leadership_tracking", (q) => q.in("team_member_id", memberIds).eq("period", period)),
          ] as const;
        case "lec_implementation":
          if (!team) return [key, null] as const;
          return [key, await latest("lec_implementation", (q) => q.eq("team_id", team.id))] as const;
        case "ixp":
          if (memberIds.length === 0) return [key, null] as const;
          return [key, await latest("ixp_tracking", (q) => q.in("team_member_id", memberIds))] as const;
        case "attendance":
          if (memberIds.length === 0) return [key, null] as const;
          return [
            key,
            await latest("attendance", (q) => q.in("team_member_id", memberIds).gte("event_date", period)),
          ] as const;
        case "team_building":
          if (!team) return [key, null] as const;
          return [key, await latest("team_building", (q) => q.eq("team_id", team.id))] as const;
        case "team_pdp":
          if (memberIds.length === 0) return [key, null] as const;
          return [
            key,
            await latest("team_pdps", (q) => q.in("team_member_id", memberIds).eq("is_active", true)),
          ] as const;
        case "performance": {
          if (memberIds.length === 0) return [key, null] as const;
          // Newest of the Target-vs-Achieved rows and the Weekly Tasks.
          const [tva, tasks] = await Promise.all([
            latest("performance_records", (q) => q.in("team_member_id", memberIds).gte("week_start_date", period)),
            latest("weekly_tasks", (q) => q.in("team_member_id", memberIds).gte("week_start_date", period)),
          ]);
          return [key, [tva, tasks].filter((v): v is string => !!v).sort().at(-1) ?? null] as const;
        }
        case "engagement":
          if (!team) return [key, null] as const;
          return [
            key,
            await latest("engagement_meetings", (q) => q.eq("team_id", team.id).gte("meeting_date", period)),
          ] as const;
        case "gcp":
          return [
            key,
            await latest("gcp_entries", (q) =>
              q.eq("submitted_by", teamLeaderId).eq("is_active", true).gte("gcp_date", period),
            ),
          ] as const;
        case "pdp_tribes": {
          if (memberIds.length === 0) return [key, null] as const;
          const { data } = await createAdminClient()
            .from("pdp_enrollments")
            .select("claimed_at")
            .in("team_member_id", memberIds)
            .neq("status", "withdrawn")
            .order("claimed_at", { ascending: false })
            .limit(1);
          return [key, data?.[0]?.claimed_at ?? null] as const;
        }
        case "rnr":
          return [
            key,
            await latest("reward_entries", (q) =>
              q
                .or(rnrSubjectFilter(memberIds, teamLeaderId))
                .eq("period", period)
                .in("status", ["pending", "approved"]),
            ),
          ] as const;
      }
    }),
  );
  return Object.fromEntries(entries);
}

export const MEMBER_TIMESTAMP_MODULE_KEYS = [
  "leadership",
  "membership_status",
  "team_pdp",
  "performance",
  "engagement",
] as const;
export type MemberTimestampModuleKey = (typeof MEMBER_TIMESTAMP_MODULE_KEYS)[number];

// Per-Junior-Manager last-updated timestamps for the modules whose rows are
// keyed per team_member_id (or, for engagement, per-JM via attendance) —
// shown alongside the aggregate module timestamp so a reviewer can see
// whether every Junior Manager under this Team Leader was actually
// covered, not just that some rows exist for the period.
export async function getModuleMemberTimestamps(
  supabase: SB,
  moduleKey: MemberTimestampModuleKey,
  teamLeaderId: string,
  period: string,
): Promise<{ memberId: string; memberName: string; updatedAt: string | null }[]> {
  const { data: team } = await supabase
    .from("teams")
    .select("id")
    .eq("team_leader_id", teamLeaderId)
    .maybeSingle();
  if (!team) return [];

  const { data: members } = await supabase
    .from("team_members")
    .select("id, full_name")
    .eq("team_id", team.id)
    .eq("is_active", true)
    .order("full_name");
  if (!members || members.length === 0) return [];

  const memberIds = members.map((m) => m.id);
  const byMember = new Map<string, string | null>();

  switch (moduleKey) {
    case "leadership": {
      const { data } = await supabase
        .from("leadership_tracking")
        .select("team_member_id, updated_at")
        .in("team_member_id", memberIds)
        .eq("period", period);
      for (const r of data ?? []) byMember.set(r.team_member_id, r.updated_at);
      break;
    }
    case "membership_status": {
      const { data } = await supabase
        .from("membership_status")
        .select("team_member_id, updated_at")
        .in("team_member_id", memberIds)
        .eq("period", period);
      for (const r of data ?? []) byMember.set(r.team_member_id, r.updated_at);
      break;
    }
    case "team_pdp": {
      const { data } = await supabase
        .from("team_pdps")
        .select("team_member_id, updated_at")
        .in("team_member_id", memberIds)
        .eq("is_active", true)
        .order("updated_at", { ascending: false });
      for (const r of data ?? []) if (!byMember.has(r.team_member_id)) byMember.set(r.team_member_id, r.updated_at);
      break;
    }
    case "performance": {
      // Newest of a member's Target-vs-Achieved rows and Weekly Tasks.
      const [{ data: tva }, { data: tasks }] = await Promise.all([
        supabase
          .from("performance_records")
          .select("team_member_id, updated_at")
          .in("team_member_id", memberIds)
          .gte("week_start_date", period),
        supabase
          .from("weekly_tasks")
          .select("team_member_id, updated_at")
          .in("team_member_id", memberIds)
          .gte("week_start_date", period),
      ]);
      for (const r of [...(tva ?? []), ...(tasks ?? [])]) {
        const current = byMember.get(r.team_member_id);
        if (!current || r.updated_at > current) byMember.set(r.team_member_id, r.updated_at);
      }
      break;
    }
    case "engagement": {
      const { data: meetings } = await supabase
        .from("engagement_meetings")
        .select("id")
        .eq("team_id", team.id)
        .gte("meeting_date", period);
      const meetingIds = (meetings ?? []).map((m) => m.id);
      if (meetingIds.length > 0) {
        const { data } = await supabase
          .from("engagement_attendance")
          .select("team_member_id, updated_at")
          .in("team_member_id", memberIds)
          .in("engagement_meeting_id", meetingIds)
          .order("updated_at", { ascending: false });
        for (const r of data ?? []) if (!byMember.has(r.team_member_id)) byMember.set(r.team_member_id, r.updated_at);
      }
      break;
    }
  }

  return members.map((m) => ({ memberId: m.id, memberName: m.full_name, updatedAt: byMember.get(m.id) ?? null }));
}
