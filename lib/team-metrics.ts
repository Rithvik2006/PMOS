import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/lib/types/database.types";
import { weeksInMonth } from "@/lib/week";

type SB = SupabaseClient<Database>;

export type MemberMetrics = {
  member: Tables<"team_members">;
  pdpPct: number | null;
  performancePct: number | null;
  efficiencyPct: number | null;
  engagementPct: number | null;
};

export type TeamMetrics = {
  byMember: MemberMetrics[];
  teamPdpPct: number | null;
  teamPerformancePct: number | null;
  teamEfficiencyPct: number | null;
  teamEngagementPct: number | null;
};

function avgOf(values: (number | null)[]): number | null {
  const nums = values.filter((v): v is number => v !== null);
  return nums.length > 0 ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length) : null;
}

// Computes the four headline metrics (PDP completion, target-vs-achieved,
// weekly-task efficiency, meeting engagement) per member and as team
// averages. Pass `period` ("YYYY-MM-01") to scope performance/weekly-tasks/
// engagement to that month; omit it for an all-time view. PDP has no time
// dimension (quarters aren't month-scoped) so it's always current-state.
export async function computeTeamMetrics(
  supabase: SB,
  teamId: string,
  members: Tables<"team_members">[],
  period?: string,
): Promise<TeamMetrics> {
  const memberIds = members.map((m) => m.id);

  // Engagement is scoped to the member, not the team: a member's attendance
  // history follows them if they're later moved to a different Senior
  // Manager's team (e.g. after the old one resigns), instead of vanishing
  // because the meeting row's team_id still points at their old team.
  const [{ data: pdps }, { data: attendanceRaw }] = await Promise.all([
    memberIds.length > 0
      ? supabase.from("team_pdps").select("*").in("team_member_id", memberIds).eq("is_active", true)
      : Promise.resolve({ data: [] as Tables<"team_pdps">[] }),
    memberIds.length > 0
      ? supabase
          .from("engagement_attendance")
          .select("*, engagement_meetings!inner(meeting_date)")
          .in("team_member_id", memberIds)
      : Promise.resolve({
          data: [] as (Tables<"engagement_attendance"> & { engagement_meetings: { meeting_date: string } })[],
        }),
  ]);

  const pdpIds = (pdps ?? []).map((p) => p.id);
  const { data: quarters } =
    pdpIds.length > 0
      ? await supabase.from("team_pdp_quarters").select("*").in("team_pdp_id", pdpIds)
      : { data: [] as Tables<"team_pdp_quarters">[] };
  const quarterIds = (quarters ?? []).map((q) => q.id);
  const { data: steps } =
    quarterIds.length > 0
      ? await supabase.from("team_pdp_action_steps").select("*").in("team_pdp_quarter_id", quarterIds)
      : { data: [] as Tables<"team_pdp_action_steps">[] };

  const weekStarts = period ? weeksInMonth(period) : null;

  let performanceQuery = supabase.from("performance_records").select("*").in("team_member_id", memberIds);
  let tasksQuery = supabase.from("weekly_tasks").select("*").in("team_member_id", memberIds);
  if (weekStarts) {
    performanceQuery = performanceQuery.in("week_start_date", weekStarts);
    tasksQuery = tasksQuery.in("week_start_date", weekStarts);
  }
  const [{ data: records }, { data: tasks }] =
    memberIds.length > 0
      ? await Promise.all([performanceQuery, tasksQuery])
      : [{ data: [] as Tables<"performance_records">[] }, { data: [] as Tables<"weekly_tasks">[] }];

  const attendance = (attendanceRaw ?? []).filter(
    (a) => !period || a.engagement_meetings.meeting_date.slice(0, 7) === period.slice(0, 7),
  );

  const pdpsByMember = new Map<string, Tables<"team_pdps">[]>();
  for (const p of pdps ?? []) {
    const list = pdpsByMember.get(p.team_member_id) ?? [];
    list.push(p);
    pdpsByMember.set(p.team_member_id, list);
  }
  const quartersByPdp = new Map<string, Tables<"team_pdp_quarters">[]>();
  for (const q of quarters ?? []) {
    const list = quartersByPdp.get(q.team_pdp_id) ?? [];
    list.push(q);
    quartersByPdp.set(q.team_pdp_id, list);
  }
  const stepsByQuarter = new Map<string, Tables<"team_pdp_action_steps">[]>();
  for (const s of steps ?? []) {
    const list = stepsByQuarter.get(s.team_pdp_quarter_id) ?? [];
    list.push(s);
    stepsByQuarter.set(s.team_pdp_quarter_id, list);
  }
  const recordsByMember = new Map<string, Tables<"performance_records">[]>();
  for (const r of records ?? []) {
    const list = recordsByMember.get(r.team_member_id) ?? [];
    list.push(r);
    recordsByMember.set(r.team_member_id, list);
  }
  const tasksByMember = new Map<string, Tables<"weekly_tasks">[]>();
  for (const t of tasks ?? []) {
    const list = tasksByMember.get(t.team_member_id) ?? [];
    list.push(t);
    tasksByMember.set(t.team_member_id, list);
  }
  const attendanceByMember = new Map<string, Tables<"engagement_attendance">[]>();
  for (const a of attendance ?? []) {
    const list = attendanceByMember.get(a.team_member_id) ?? [];
    list.push(a);
    attendanceByMember.set(a.team_member_id, list);
  }

  const byMember: MemberMetrics[] = members.map((member) => {
    const memberPdps = pdpsByMember.get(member.id) ?? [];
    const allQuarters = memberPdps.flatMap((p) => quartersByPdp.get(p.id) ?? []);
    const totalSlots = memberPdps.length * 2;
    const completedSlots = allQuarters.filter((q) => {
      const qSteps = stepsByQuarter.get(q.id) ?? [];
      return qSteps.length > 0 && qSteps.every((s) => s.is_completed);
    }).length;
    const pdpPct = totalSlots > 0 ? Math.round((completedSlots / totalSlots) * 100) : null;

    const memberRecords = recordsByMember.get(member.id) ?? [];
    const targetSum = memberRecords.reduce((sum, r) => sum + (r.target ?? 0), 0);
    const achievedSum = memberRecords.reduce((sum, r) => sum + (r.achieved ?? 0), 0);
    const performancePct = targetSum > 0 ? Math.round((achievedSum / targetSum) * 100) : null;

    const memberTasks = tasksByMember.get(member.id) ?? [];
    const efficiencyPct =
      memberTasks.length > 0
        ? Math.round((memberTasks.filter((t) => t.is_completed).length / memberTasks.length) * 100)
        : null;

    const memberAttendance = attendanceByMember.get(member.id) ?? [];
    const engagementPct =
      memberAttendance.length > 0
        ? Math.round(
            (memberAttendance.filter((a) => a.status === "present" || a.status === "late").length /
              memberAttendance.length) *
              100,
          )
        : null;

    return { member, pdpPct, performancePct, efficiencyPct, engagementPct };
  });

  return {
    byMember,
    teamPdpPct: avgOf(byMember.map((m) => m.pdpPct)),
    teamPerformancePct: avgOf(byMember.map((m) => m.performancePct)),
    teamEfficiencyPct: avgOf(byMember.map((m) => m.efficiencyPct)),
    teamEngagementPct: avgOf(byMember.map((m) => m.engagementPct)),
  };
}
