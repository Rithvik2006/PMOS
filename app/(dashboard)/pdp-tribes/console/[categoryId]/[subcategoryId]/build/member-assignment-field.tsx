"use client";

import { Checkbox } from "@/components/ui/checkbox";

export type EnrolledMemberOption = { team_member_id: string; full_name: string };

export function MemberAssignmentField({
  value,
  onChange,
  members,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  members: EnrolledMemberOption[];
}) {
  return (
    <div className="space-y-1">
      <label className="text-sm font-medium">Visible to (leave empty for everyone enrolled)</label>
      {members.length === 0 ? (
        <p className="text-muted-foreground text-sm">No one is enrolled yet — this will be visible to everyone once someone claims a slot.</p>
      ) : (
        <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border p-2">
          {members.map((m) => (
            <label key={m.team_member_id} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={value.includes(m.team_member_id)}
                onCheckedChange={(checked) =>
                  onChange(
                    checked
                      ? [...value, m.team_member_id]
                      : value.filter((id) => id !== m.team_member_id),
                  )
                }
              />
              {m.full_name}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
