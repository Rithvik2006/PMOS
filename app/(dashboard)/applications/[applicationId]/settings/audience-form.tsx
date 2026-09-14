"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateApplicationAudience } from "@/lib/actions/applications";
import {
  APPLICATION_AUDIENCE_TYPES,
  APPLICATION_AUDIENCE_TYPE_LABELS,
  AUDIENCE_TYPES_WITH_DEPARTMENT,
  type ApplicationAudienceType,
} from "@/lib/validation/applications";

type Person =
  | { type: "sm"; user_id: string; full_name: string; department_name: string | null }
  | { type: "jm"; team_member_id: string; full_name: string; department_name: string | null };

function personKey(p: { type: "sm" | "jm"; user_id?: string; team_member_id?: string }) {
  return p.type === "sm" ? `sm:${p.user_id}` : `jm:${p.team_member_id}`;
}

export function AudienceForm({
  applicationId,
  departments,
  people,
  initialAudienceType,
  initialDepartmentId,
  initialSelectedKeys,
}: {
  applicationId: string;
  departments: { id: string; name: string }[];
  people: Person[];
  initialAudienceType: ApplicationAudienceType;
  initialDepartmentId: string | null;
  initialSelectedKeys: string[];
}) {
  const router = useRouter();
  const [audienceType, setAudienceType] = useState<ApplicationAudienceType>(initialAudienceType);
  const [departmentId, setDepartmentId] = useState<string | null>(initialDepartmentId);
  const [selected, setSelected] = useState<Set<string>>(new Set(initialSelectedKeys));
  const [isSaving, setIsSaving] = useState(false);

  const needsDepartment = AUDIENCE_TYPES_WITH_DEPARTMENT.has(audienceType);
  const needsPeoplePicker = audienceType === "specific_people";

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function handleSave() {
    setIsSaving(true);
    try {
      const specific_people = people
        .filter((p) => selected.has(personKey(p)))
        .map((p) => (p.type === "sm" ? { type: "sm" as const, user_id: p.user_id } : { type: "jm" as const, team_member_id: p.team_member_id }));
      await updateApplicationAudience(applicationId, {
        application_id: applicationId,
        audience_type: audienceType,
        audience_department_id: needsDepartment ? departmentId : null,
        specific_people,
      });
      toast.success("Audience updated");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save audience");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Who can see and fill this</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Select value={audienceType} onValueChange={(v) => v && setAudienceType(v as ApplicationAudienceType)}>
          <SelectTrigger className="w-full">
            <SelectValue>
              {(v: string | null) =>
                APPLICATION_AUDIENCE_TYPE_LABELS[(v ?? "everyone") as ApplicationAudienceType]
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {APPLICATION_AUDIENCE_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {APPLICATION_AUDIENCE_TYPE_LABELS[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {needsDepartment && (
          // value is always a defined string (never undefined) so the Select
          // stays controlled from the first render — switching between
          // undefined and a string trips Base UI's controlled/uncontrolled
          // warning.
          <Select value={departmentId ?? ""} onValueChange={(v) => v && setDepartmentId(v)}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select a department">
                {(v: string | null) => (v ? (departments.find((d) => d.id === v)?.name ?? "Select a department") : "Select a department")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {departments.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {needsPeoplePicker && (
          <div className="max-h-64 space-y-1 overflow-y-auto rounded-md border p-2">
            {people.length === 0 ? (
              <p className="text-muted-foreground p-2 text-sm">No one to choose from yet.</p>
            ) : (
              people.map((p) => {
                const key = personKey(p);
                return (
                  <label key={key} className="hover:bg-accent flex items-center gap-2 rounded px-1.5 py-1 text-sm">
                    <Checkbox checked={selected.has(key)} onCheckedChange={() => toggle(key)} />
                    <span>{p.full_name}</span>
                    <span className="text-muted-foreground text-xs">
                      {p.type === "sm" ? "Senior Manager" : "Junior Manager"}
                      {p.department_name ? ` · ${p.department_name}` : ""}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        )}

        <Button onClick={handleSave} disabled={isSaving}>
          {isSaving ? "Saving..." : "Save audience"}
        </Button>
      </CardContent>
    </Card>
  );
}
