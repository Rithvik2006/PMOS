"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createBulkAttendance } from "@/lib/actions/attendance";
import { ATTENDANCE_STATUSES, ATTENDANCE_STATUS_LABELS } from "@/lib/validation/attendance";
import { SingleFileField, ScreenshotsField } from "./reference-files-fields";

export type AttendanceTeamGroup = {
  teamId: string;
  departmentId: string | null;
  teamLeaderId: string;
  teamLeaderName: string;
  members: { id: string; full_name: string }[];
};

type DepartmentOption = { id: string; name: string };
type PmManagerOption = { id: string; full_name: string };
type Status = (typeof ATTENDANCE_STATUSES)[number];
type Scope = "team" | "department_sm" | "department_all" | "all_sm";
type Person = { id: string; full_name: string; subject_type: "jm" | "sm" };

const SCOPE_LABELS: Record<Scope, string> = {
  team: "One team (Senior Manager + Junior Managers)",
  department_sm: "A department's Senior Managers only",
  department_all: "A whole department (Senior Managers + Junior Managers)",
  all_sm: "All Senior Managers",
};

function personsForScope(
  scope: Scope,
  teamId: string,
  departmentId: string,
  teamGroups: AttendanceTeamGroup[],
  pmManagers: PmManagerOption[],
): Person[] {
  switch (scope) {
    case "team": {
      const team = teamGroups.find((t) => t.teamId === teamId);
      if (!team) return [];
      return [
        { id: team.teamLeaderId, full_name: `${team.teamLeaderName} (Senior Manager)`, subject_type: "sm" },
        ...team.members.map((m) => ({ id: m.id, full_name: m.full_name, subject_type: "jm" as const })),
      ];
    }
    case "department_sm":
      return teamGroups
        .filter((t) => t.departmentId === departmentId)
        .map((t) => ({ id: t.teamLeaderId, full_name: t.teamLeaderName, subject_type: "sm" as const }));
    case "department_all":
      return teamGroups
        .filter((t) => t.departmentId === departmentId)
        .flatMap((t) => [
          { id: t.teamLeaderId, full_name: `${t.teamLeaderName} (Senior Manager)`, subject_type: "sm" as const },
          ...t.members.map((m) => ({ id: m.id, full_name: m.full_name, subject_type: "jm" as const })),
        ]);
    case "all_sm":
      // PM Managers sit at the same tier as Senior Managers under People
      // Management, so they're folded into "all SMs" alongside team leaders.
      return [
        ...teamGroups.map((t) => ({ id: t.teamLeaderId, full_name: t.teamLeaderName, subject_type: "sm" as const })),
        ...pmManagers.map((p) => ({ id: p.id, full_name: `${p.full_name} (PM Manager)`, subject_type: "sm" as const })),
      ];
  }
}

function initialState(persons: Person[]) {
  const included: Record<string, boolean> = {};
  const statuses: Record<string, Status> = {};
  for (const p of persons) {
    included[p.id] = true;
    statuses[p.id] = "present";
  }
  return { included, statuses };
}

export function BulkAttendanceDialog({
  teamGroups,
  departments,
  pmManagers,
}: {
  teamGroups: AttendanceTeamGroup[];
  departments: DepartmentOption[];
  pmManagers: PmManagerOption[];
}) {
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<Scope>("team");
  const [teamId, setTeamId] = useState(teamGroups[0]?.teamId ?? "");
  const [departmentId, setDepartmentId] = useState(departments[0]?.id ?? "");
  const persons = personsForScope(scope, teamId, departmentId, teamGroups, pmManagers);
  const [{ included, statuses }, setState] = useState(() => initialState(persons));
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [eventName, setEventName] = useState("");
  const [remarks, setRemarks] = useState("");
  const [agendaImagePath, setAgendaImagePath] = useState("");
  const [momPath, setMomPath] = useState("");
  const [screenshotPaths, setScreenshotPaths] = useState<string[]>([]);
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();
  // Reference files are event-level, not per-person — any team the actor
  // can record for works as the storage path anchor (admin/pm_manager/lcp
  // can write anywhere; a VP's teamGroups are already department-scoped).
  const anchorTeamId = teamGroups[0]?.teamId ?? "";

  function applyScope(nextScope: Scope, nextTeamId = teamId, nextDeptId = departmentId) {
    setScope(nextScope);
    setTeamId(nextTeamId);
    setDepartmentId(nextDeptId);
    setState(initialState(personsForScope(nextScope, nextTeamId, nextDeptId, teamGroups, pmManagers)));
  }

  function toggleIncluded(id: string) {
    setState((prev) => ({ ...prev, included: { ...prev.included, [id]: !prev.included[id] } }));
  }

  function setStatus(id: string, status: Status) {
    setState((prev) => ({ ...prev, statuses: { ...prev.statuses, [id]: status } }));
  }

  async function handleSubmit() {
    if (!eventName.trim()) {
      toast.error("Enter an event name");
      return;
    }
    const entries = persons
      .filter((p) => included[p.id])
      .map((p) => ({ subject_type: p.subject_type, subject_id: p.id, status: statuses[p.id] ?? "present" }));
    if (entries.length === 0) {
      toast.error("Select at least one person");
      return;
    }
    setIsPending(true);
    try {
      const { created } = await createBulkAttendance({
        event_date: eventDate,
        event_name: eventName,
        remarks: remarks || "",
        agenda_image_path: agendaImagePath,
        mom_path: momPath,
        screenshot_paths: screenshotPaths,
        entries,
      });
      toast.success(`Recorded attendance for ${created} ${created === 1 ? "person" : "people"}`);
      setOpen(false);
      setEventName("");
      setRemarks("");
      setAgendaImagePath("");
      setMomPath("");
      setScreenshotPaths([]);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to record attendance");
    } finally {
      setIsPending(false);
    }
  }

  if (teamGroups.length === 0 && pmManagers.length === 0) return null;
  const needsDepartment = scope === "department_sm" || scope === "department_all";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>Record for multiple people</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Record attendance for multiple people</DialogTitle>
          <DialogDescription>
            One event, everyone at once — uncheck anyone who shouldn&apos;t get a record and adjust individual
            statuses as needed.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Mark attendance for</label>
            <Select value={scope} onValueChange={(v) => v && applyScope(v as Scope)}>
              <SelectTrigger className="w-full">
                <SelectValue>{(value: Scope | null) => (value ? SCOPE_LABELS[value] : "Select scope")}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="team">{SCOPE_LABELS.team}</SelectItem>
                {departments.length > 0 && (
                  <>
                    <SelectItem value="department_sm">{SCOPE_LABELS.department_sm}</SelectItem>
                    <SelectItem value="department_all">{SCOPE_LABELS.department_all}</SelectItem>
                  </>
                )}
                <SelectItem value="all_sm">{SCOPE_LABELS.all_sm}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {scope === "team" && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Team</label>
              <Select value={teamId} onValueChange={(v) => v && applyScope("team", v)}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a team">
                    {(value: string | null) =>
                      teamGroups.find((t) => t.teamId === value)?.teamLeaderName ?? "Select a team"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {teamGroups.map((t) => (
                    <SelectItem key={t.teamId} value={t.teamId}>
                      {t.teamLeaderName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {needsDepartment && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Department</label>
              <Select value={departmentId} onValueChange={(v) => v && applyScope(scope, teamId, v)}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a department">
                    {(value: string | null) => departments.find((d) => d.id === value)?.name ?? "Select a department"}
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
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-sm font-medium">Date</label>
            <Input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Meeting / Event</label>
            <Input value={eventName} onChange={(e) => setEventName(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium">Attendance ({persons.length} people)</label>
            {persons.length === 0 ? (
              <p className="text-muted-foreground rounded-md border p-3 text-sm">Nobody found for this selection.</p>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto rounded-md border p-3">
                {persons.map((person) => (
                  <div key={person.id} className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={included[person.id] ?? false}
                        onCheckedChange={() => toggleIncluded(person.id)}
                      />
                      {person.full_name}
                    </label>
                    <Select
                      value={statuses[person.id] ?? "present"}
                      onValueChange={(v) => v && setStatus(person.id, v as Status)}
                      disabled={!included[person.id]}
                    >
                      <SelectTrigger className="w-44">
                        <SelectValue>
                          {(value: Status | null) => (value ? ATTENDANCE_STATUS_LABELS[value] : "Status")}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {ATTENDANCE_STATUSES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {ATTENDANCE_STATUS_LABELS[s]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            )}
          </div>

          <SingleFileField
            label="Agenda picture (optional, for their reference)"
            teamId={anchorTeamId}
            path={agendaImagePath}
            accept="image/*"
            onUploaded={setAgendaImagePath}
          />
          <SingleFileField
            label="Minutes of Meeting (optional, for their reference)"
            teamId={anchorTeamId}
            path={momPath}
            accept="application/pdf,image/*"
            onUploaded={setMomPath}
          />
          <ScreenshotsField teamId={anchorTeamId} paths={screenshotPaths} onChange={setScreenshotPaths} />

          <div className="space-y-1.5">
            <label className="text-sm font-medium">Remarks (optional, applies to everyone included)</label>
            <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </div>

          <DialogFooter>
            <Button onClick={handleSubmit} disabled={isPending || persons.length === 0}>
              {isPending ? "Saving..." : "Record"}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
