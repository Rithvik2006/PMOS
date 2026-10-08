import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatWeekLabel } from "@/lib/week";
import type { Tables } from "@/lib/types/database.types";
import {
  RecordPerformanceDialog,
  QuickAddWeeklyTask,
  WeekCommentBox,
  WeeklyTaskCheckbox,
  RemoveWeeklyTaskButton,
} from "./performance-dialogs";

// One Junior Manager's week: tasks up front (with an inline add box), the
// target/achieved table folded away. Shared by the Senior Manager's
// Performance page and the org-manager team tracker so both look and work
// the same — only `isOverride` / `canRemoveTasks` differ.
export function MemberWeekCard({
  anchorId,
  member,
  week,
  tasks,
  parameters,
  recordsByParameter,
  comment,
  commentVisibleToMember,
  isOverride = false,
  canRemoveTasks = true,
}: {
  anchorId: string;
  member: { id: string; full_name: string };
  week: string;
  tasks: Tables<"weekly_tasks">[];
  parameters: Tables<"performance_parameters">[];
  // This member's records for `week`, keyed by parameter id.
  recordsByParameter: Map<string, Tables<"performance_records">>;
  // This week's optional comment for the member.
  comment: string | null;
  commentVisibleToMember: boolean;
  // Org managers overwriting an SM's numbers must give a reason.
  isOverride?: boolean;
  canRemoveTasks?: boolean;
}) {
  const done = tasks.filter((t) => t.is_completed).length;
  const recorded = parameters.filter((p) => {
    const r = recordsByParameter.get(p.id);
    return r && (r.target !== null || r.achieved !== null);
  }).length;

  return (
    <Card id={anchorId} className="scroll-mt-4">
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span>{member.full_name}</span>
          <span className="text-muted-foreground text-xs font-normal">
            {tasks.length === 0 ? "No tasks" : `${done}/${tasks.length} tasks done`}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <p className="text-sm font-medium">Weekly Tasks · {formatWeekLabel(week)}</p>
          {tasks.length === 0 ? (
            <p className="text-muted-foreground text-xs">No tasks assigned yet.</p>
          ) : (
            <ul className="space-y-1">
              {tasks.map((t) => (
                <li key={t.id} className="flex items-center gap-2 text-sm">
                  <WeeklyTaskCheckbox id={t.id} isCompleted={t.is_completed} />
                  <span className={t.is_completed ? "flex-1 line-through opacity-70" : "flex-1"}>{t.task_text}</span>
                  {canRemoveTasks && <RemoveWeeklyTaskButton id={t.id} />}
                </li>
              ))}
            </ul>
          )}
          <QuickAddWeeklyTask teamMemberId={member.id} weekStartDate={week} />
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Comment</p>
          <WeekCommentBox
            // Remount when the saved value changes so the box resets to it.
            key={`${member.id}|${week}|${comment ?? ""}|${commentVisibleToMember}`}
            teamMemberId={member.id}
            memberName={member.full_name}
            weekStartDate={week}
            initialComment={comment}
            initialVisible={commentVisibleToMember}
          />
        </div>

        <details className="rounded-lg border">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
            Performance targets
            <span className="text-muted-foreground ml-2 text-xs font-normal">
              {recorded}/{parameters.length} recorded
            </span>
          </summary>
          <div className="border-t px-3 pb-3">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Parameter</TableHead>
                  <TableHead>Target / Achieved</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {parameters.map((p) => {
                  const record = recordsByParameter.get(p.id);
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">
                        {p.parameter_name}
                        {p.team_id && (
                          <Badge variant="outline" className="ml-2">
                            Custom
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <RecordPerformanceDialog
                          // Remount when the week or saved values change: the form's defaults (including the
                          // week it saves to) are only read on mount, so a reused instance would show and
                          // save against the previously viewed week.
                          key={`${week}|${record?.target ?? ""}|${record?.achieved ?? ""}`}
                          parameterId={p.id}
                          parameterName={p.parameter_name}
                          teamMemberId={member.id}
                          weekStartDate={week}
                          weekLabel={formatWeekLabel(week)}
                          current={record ? { target: record.target, achieved: record.achieved } : null}
                          isOverride={isOverride}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}
