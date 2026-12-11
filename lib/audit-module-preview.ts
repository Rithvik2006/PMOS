import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database.types";
import { cycleMeetings, rnrSubjectFilter } from "@/lib/audit-completion";
import type { AuditModuleKey } from "@/lib/audit-modules";
import { shiftPeriod } from "@/lib/period";
import { weeksInMonth } from "@/lib/week";

type FieldValue = string | number | boolean | null | undefined;
type PerformanceDetails = { memberId: string; memberName: string; week: string } & (
  | { kind: "target"; activity: string; target: number | null; achieved: number | null; leader?: boolean; monthly?: boolean }
  | { kind: "task"; task: string; completed: boolean }
);
export type PreviewRow = {
  title: string;
  updatedAt: string;
  fields: { label: string; value: string }[];
  performance?: PerformanceDetails;
};
const previewLimit = 25;

function entry(title: string, updatedAt: string, fields: Record<string, FieldValue>): PreviewRow {
  return {
    title, updatedAt,
    fields: Object.entries(fields).flatMap(([label, value]) =>
      value == null || value === "" ? [] : [{ label, value: typeof value === "boolean" ? (value ? "Yes" : "No") : String(value) }],
    ),
  };
}

async function rows<T>(
  query: PromiseLike<{ data: T[] | null; error: unknown }>,
  map: (value: T) => PreviewRow,
) {
  const { data, error } = await query;
  if (error) throw new Error("Could not load the page preview.");
  return (data ?? []).map(map);
}

function performanceEntry(updatedAt: string, performance: PerformanceDetails): PreviewRow {
  return { title: performance.memberName, updatedAt, fields: [], performance };
}

export async function getAuditModulePreview(
  supabase: SupabaseClient<Database>, key: AuditModuleKey, leaderId: string, period: string, deadline?: string,
) {
  const nextMonth = shiftPeriod(period, 1);
  const { data: team, error: teamError } = await supabase.from("teams").select("id").eq("team_leader_id", leaderId).maybeSingle();
  if (teamError) throw new Error("Could not load the audited team.");
  const { data: members, error: membersError } = team
    ? await supabase.from("team_members").select("id, full_name").eq("team_id", team.id).eq("is_active", true)
    : { data: [], error: null };
  if (membersError) throw new Error("Could not load the audited team.");
  const names = new Map((members ?? []).map((member) => [member.id, member.full_name]));
  const ids = [...names.keys()];
  const nameOf = (id: string | null) => id ? names.get(id) ?? "Junior Manager" : "Team Leader";
  const limit = previewLimit + 1;

  async function load(): Promise<PreviewRow[]> {
    switch (key) {
      case "personal_details":
        // Contact details, birth date and arbitrary profile data are excluded.
        return rows(supabase.from("personal_details")
          .select("college, area_of_study, year_of_studies, previous_department, previous_role, recruitment_cycle, updated_at")
          .eq("user_id", leaderId).order("updated_at", { ascending: false }).limit(limit),
        (r) => entry("Personal details", r.updated_at, { College: r.college, "Area of study": r.area_of_study, "Year of studies": r.year_of_studies, "Previous department": r.previous_department, "Previous role": r.previous_role, "Recruitment cycle": r.recruitment_cycle }));
      case "personal_pdp":
        return rows(supabase.from("personal_pdps")
          .select("pdp_name, status, completion_percentage, target_date, action_steps, updated_at")
          .eq("user_id", leaderId).eq("is_active", true).order("updated_at", { ascending: false }).limit(limit),
        (r) => entry(r.pdp_name, r.updated_at, { Status: r.status, Progress: `${r.completion_percentage}%`, "Target date": r.target_date, "Action steps": r.action_steps }));
      case "membership_status":
        if (!ids.length) return [];
        return rows(supabase.from("membership_status").select("team_member_id, status, remarks, updated_at")
          .in("team_member_id", ids).eq("period", period).order("updated_at", { ascending: false }).limit(limit),
        (r) => entry(nameOf(r.team_member_id), r.updated_at, { Status: r.status, Remarks: r.remarks }));
      case "leadership":
        if (!ids.length) return [];
        return rows(supabase.from("leadership_tracking").select("team_member_id, stage, remarks, updated_at")
          .in("team_member_id", ids).eq("period", period).order("updated_at", { ascending: false }).limit(limit),
        (r) => entry(nameOf(r.team_member_id), r.updated_at, { Stage: r.stage, Remarks: r.remarks }));
      case "lec_implementation":
        if (!team) return [];
        return rows(supabase.from("lec_implementation").select("is_completed, updated_at, phase:lec_phases(phase_name)")
          .eq("team_id", team.id).order("updated_at", { ascending: false }).limit(limit),
        (r) => entry(r.phase?.phase_name ?? "LEC phase", r.updated_at, { Completed: r.is_completed }));
      case "ixp":
        if (!ids.length) return [];
        return rows(supabase.from("ixp_tracking").select("team_member_id, interest, program_type, updated_at")
          .in("team_member_id", ids).order("updated_at", { ascending: false }).limit(limit),
        (r) => entry(nameOf(r.team_member_id), r.updated_at, { Interest: r.interest, Programme: r.program_type }));
      case "attendance":
        if (!ids.length) return [];
        return rows(supabase.from("attendance").select("team_member_id, event_name, event_date, status, remarks, updated_at")
          .in("team_member_id", ids).gte("event_date", period).lt("event_date", nextMonth).order("updated_at", { ascending: false }).limit(limit),
        (r) => entry(`${nameOf(r.team_member_id)} · ${r.event_name}`, r.updated_at, { Date: r.event_date, Attendance: r.status, Remarks: r.remarks }));
      case "team_building":
        if (!team) return [];
        return rows(supabase.from("team_building").select("team_name, mission, vision, team_goals, team_values, team_song, updated_at")
          .eq("team_id", team.id).order("updated_at", { ascending: false }).limit(limit),
        (r) => entry(r.team_name ?? "Team profile", r.updated_at, { Mission: r.mission, Vision: r.vision, Goals: r.team_goals, Values: r.team_values, Song: r.team_song }));
      case "team_pdp":
        if (!ids.length) return [];
        return rows(supabase.from("team_pdps").select("team_member_id, pdp_name, updated_at, quarters:team_pdp_quarters(quarter, progress_notes, updated_at, steps:team_pdp_action_steps(step_text, step_order, is_completed, kpi, measure_of_success, updated_at))")
          .in("team_member_id", ids).eq("is_active", true).order("updated_at", { ascending: false }).limit(limit),
        (r) => {
          const fields: Record<string, FieldValue> = { PDP: r.pdp_name };
          const timestamps = [r.updated_at];
          for (const quarter of r.quarters.sort((a, b) => a.quarter - b.quarter)) {
            timestamps.push(quarter.updated_at);
            fields[`Quarter ${quarter.quarter} progress`] = quarter.progress_notes;
            fields[`Quarter ${quarter.quarter} steps`] = quarter.steps.sort((a, b) => a.step_order - b.step_order).map((step) => {
              timestamps.push(step.updated_at);
              return [step.step_text, step.is_completed ? "Complete" : "Open", step.kpi, step.measure_of_success].filter(Boolean).join(" · ");
            }).join("\n");
          }
          return entry(nameOf(r.team_member_id), timestamps.sort((a, b) => Date.parse(b) - Date.parse(a))[0], fields);
        });
      case "performance": {
        const weeks = weeksInMonth(period);
        const [targets, tasks, leaderTargets] = await Promise.all([
          ids.length ? rows(supabase.from("performance_records").select("team_member_id, target, achieved, week_start_date, updated_at, parameter:performance_parameters(parameter_name)")
            .in("team_member_id", ids).in("week_start_date", weeks).order("updated_at", { ascending: false }).limit(limit),
          (r) => performanceEntry(r.updated_at, {
            kind: "target", memberId: r.team_member_id, memberName: nameOf(r.team_member_id), week: r.week_start_date,
            activity: r.parameter?.parameter_name ?? "Performance activity", target: r.target, achieved: r.achieved,
          })) : [],
          ids.length ? rows(supabase.from("weekly_tasks").select("team_member_id, task_text, week_start_date, is_completed, updated_at")
            .in("team_member_id", ids).in("week_start_date", weeks).order("updated_at", { ascending: false }).limit(limit),
          (r) => performanceEntry(r.updated_at, {
            kind: "task", memberId: r.team_member_id, memberName: nameOf(r.team_member_id), week: r.week_start_date,
            task: r.task_text, completed: r.is_completed,
          })) : [],
          rows(supabase.from("sm_tva_records").select("parameter_name, target, achieved, period_date, period_type, updated_at")
            .eq("senior_manager_id", leaderId)
            .or(`and(period_type.eq.monthly,period_date.eq.${period}),and(period_type.eq.weekly,period_date.in.(${weeks.join(",")}))`)
            .order("updated_at", { ascending: false }).limit(limit),
          (r) => performanceEntry(r.updated_at, {
            kind: "target", leader: true, monthly: r.period_type === "monthly", memberId: leaderId, memberName: "Team Leader",
            week: r.period_date, activity: r.parameter_name, target: r.target, achieved: r.achieved,
          })),
        ]);
        return [...leaderTargets, ...targets, ...tasks];
      }
      case "engagement":
        if (!team) return [];
        return (await cycleMeetings(supabase, team.id, leaderId, period, deadline)).map((r) =>
          entry(r.engagement_type ?? "Engagement", r.updated_at, { Date: r.meeting_date, Time: r.meeting_time, Agenda: r.agenda, Feedback: r.qualitative_feedback }));
      case "gcp":
        return rows(supabase.from("gcp_entries").select("gcp_name, gcp_date, about, problem, explanation, updated_at")
          .eq("submitted_by", leaderId).eq("is_active", true).gte("gcp_date", period).lt("gcp_date", nextMonth).order("updated_at", { ascending: false }).limit(limit),
        (r) => entry(r.gcp_name, r.updated_at, { Date: r.gcp_date, About: r.about, Problem: r.problem, Explanation: r.explanation }));
      case "rnr":
        return rows(supabase.from("reward_entries").select("team_member_id, task_label, points, multiplier, status, updated_at")
          .or(rnrSubjectFilter(ids, leaderId)).eq("period", period).order("updated_at", { ascending: false }).limit(limit),
        (r) => entry(nameOf(r.team_member_id), r.updated_at, { Activity: r.task_label ?? "Manual award", Quantity: r.multiplier, Points: r.points, Status: r.status }));
      case "pdp_tribes":
        if (!ids.length) return [];
        return rows(supabase.from("pdp_enrollments").select("team_member_id, status, claimed_at, subcategory:pdp_subcategories(title)")
          .in("team_member_id", ids).neq("status", "withdrawn").order("claimed_at", { ascending: false }).limit(limit),
        (r) => entry(nameOf(r.team_member_id), r.claimed_at, { Slot: r.subcategory?.title, Status: r.status }));
    }
  }

  const data = (await load()).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  if (key === "performance") {
    const leaderTargets = data.filter((row) => row.performance?.kind === "target" && row.performance.leader);
    const memberTargets = data.filter((row) => row.performance?.kind === "target" && !row.performance.leader);
    const tasks = data.filter((row) => row.performance?.kind === "task");
    const groups = [leaderTargets, memberTargets, tasks];
    return { rows: groups.flatMap((group) => group.slice(0, previewLimit)), truncated: groups.some((group) => group.length > previewLimit) };
  }
  return { rows: data.slice(0, previewLimit), truncated: data.length > previewLimit };
}
