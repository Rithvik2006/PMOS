import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { currentWeekStart, formatWeekLabel } from "@/lib/week";
import { getWeeklyReport, normalizeWeek, shiftWeek } from "@/lib/weekly-report";
import { WeeklyReportView } from "./weekly-report-view";

const REPORT_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

export default async function WeeklyReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!REPORT_ROLES.includes(user.role)) redirect("/dashboard");

  const thisWeek = currentWeekStart();
  const selected = normalizeWeek((await searchParams).week, thisWeek);
  const supabase = await createClient();
  const report = await getWeeklyReport(supabase, selected);

  const nav = "hover:bg-accent inline-flex size-8 items-center justify-center rounded-md border";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Weekly Reports</h1>
          <p className="text-muted-foreground">
            How every team did in {formatWeekLabel(selected)}
            {selected === thisWeek ? " (this week, still in progress)" : ""}: tasks, targets, engagement and rewards.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href={`/weekly-reports?week=${shiftWeek(selected, -1)}`} className={nav} aria-label="Previous week">
            <ChevronLeft className="size-4" />
          </Link>
          <span className="min-w-36 text-center text-sm font-medium">{formatWeekLabel(selected)}</span>
          <Link href={`/weekly-reports?week=${shiftWeek(selected, 1)}`} className={nav} aria-label="Next week">
            <ChevronRight className="size-4" />
          </Link>
          {selected !== thisWeek && (
            <Link href="/weekly-reports" className="text-primary text-sm hover:underline">
              This week
            </Link>
          )}
        </div>
      </div>

      <WeeklyReportView data={report} />
    </div>
  );
}
