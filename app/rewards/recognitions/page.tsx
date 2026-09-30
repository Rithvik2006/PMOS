import { getLeaderboard, getStandingsPublic } from "@/lib/rewards-public-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentPeriod, formatPeriod, shiftPeriod } from "@/lib/period";
import { NavSelect } from "../_components/nav-select";
import { NavTabs } from "../_components/nav-tabs";
import { RecognitionsView } from "./recognitions-view";
import { StandingsHidden } from "../_components/standings-hidden";

// Always render per request: whether standings are visible is an admin-toggled
// setting (rewards_settings), so a build-time snapshot would freeze the page
// in whatever state it was in at deploy.
export const dynamic = "force-dynamic";

type Granularity = "month" | "quarter";

function monthOptions(count: number): string[] {
  const months: string[] = [];
  let period = currentPeriod();
  for (let i = 0; i < count; i++) {
    months.push(period);
    period = shiftPeriod(period, -1);
  }
  return months;
}

function quarterAnchors(count: number): string[] {
  const anchors: string[] = [];
  let period = currentPeriod();
  for (let i = 0; i < count; i++) {
    anchors.push(period);
    period = shiftPeriod(period, -3);
  }
  return anchors;
}

// A "quarter" is a 3-month rolling window ending at its anchor month.
function periodsForQuarter(anchor: string): string[] {
  return [anchor, shiftPeriod(anchor, -1), shiftPeriod(anchor, -2)];
}

export default async function RewardsRecognitionsPage({
  searchParams,
}: {
  searchParams: Promise<{ granularity?: string; period?: string; department?: string }>;
}) {
  if (!(await getStandingsPublic())) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">🏆 Recognitions</h1>
          <p className="text-muted-foreground text-sm">Top performers by month and quarter — overall and per department.</p>
        </div>
        <StandingsHidden />
      </div>
    );
  }

  const { granularity: rawGranularity, period: rawPeriod, department: departmentFilter } = await searchParams;
  const granularity: Granularity = rawGranularity === "quarter" ? "quarter" : "month";
  const isOverall = !rawPeriod || rawPeriod === "overall";
  const anchor = !isOverall ? rawPeriod! : currentPeriod();

  const admin = createAdminClient();
  const { data: departments } = await admin.from("departments").select("id, name").eq("is_active", true).order("name");

  const periods = isOverall ? undefined : granularity === "month" ? [anchor] : periodsForQuarter(anchor);
  const { members: allMembers } = await getLeaderboard(periods);
  const selectedDepartment = (departments ?? []).find((d) => d.id === departmentFilter);
  const members = selectedDepartment ? allMembers.filter((m) => m.department_name === selectedDepartment.name) : allMembers;

  function buildHref(overrides: { granularity?: string; period?: string; department?: string }) {
    const params = new URLSearchParams();
    const next = {
      granularity,
      period: isOverall ? "overall" : anchor,
      department: departmentFilter ?? "all",
      ...overrides,
    };
    if (next.granularity !== "month") params.set("granularity", next.granularity);
    if (next.period !== "overall") params.set("period", next.period);
    if (next.department !== "all") params.set("department", next.department);
    const qs = params.toString();
    return `/rewards/recognitions${qs ? `?${qs}` : ""}`;
  }

  const granularityOptions = [
    { value: "month", label: "Monthly", href: buildHref({ granularity: "month", period: "overall" }) },
    { value: "quarter", label: "Quarterly", href: buildHref({ granularity: "quarter", period: "overall" }) },
  ];
  const periodOptions = [
    { value: "overall", label: "Overall (all time)", href: buildHref({ period: "overall" }) },
    ...(granularity === "month"
      ? monthOptions(6).map((m) => ({ value: m, label: formatPeriod(m), href: buildHref({ period: m }) }))
      : quarterAnchors(4).map((a) => ({ value: a, label: `Quarter ending ${formatPeriod(a)}`, href: buildHref({ period: a }) }))),
  ];
  const departmentOptions = [
    { value: "all", label: "All departments", href: buildHref({ department: "all" }) },
    ...(departments ?? []).map((d) => ({ value: d.id, label: d.name, href: buildHref({ department: d.id }) })),
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">🏆 Recognitions</h1>
        <p className="text-muted-foreground text-sm">Top performers by month and quarter — overall and per department.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <NavTabs value={granularity} options={granularityOptions} />
        <NavSelect value={isOverall ? "overall" : anchor} options={periodOptions} className="w-52" />
        <NavSelect value={departmentFilter ?? "all"} options={departmentOptions} className="w-52" />
      </div>

      <RecognitionsView members={members} />
    </div>
  );
}
