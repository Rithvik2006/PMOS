"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  engagementMeetingFormSchema,
  type EngagementMeetingFormValues,
  ENGAGEMENT_TYPES,
  SYNERGY_MEET_TYPE,
  MEETING_ATTENDANCE_STATUSES,
  MEETING_ATTENDANCE_LABELS,
} from "@/lib/validation/engagement";

import { createEngagementMeeting, updateEngagementMeeting } from "@/lib/actions/engagement";
import { uploadEngagementFile } from "@/lib/storage";
import type { Tables } from "@/lib/types/database.types";

const CUSTOM_TYPE_SENTINEL = "__custom__";
// Base UI's Select decides controlled-vs-uncontrolled from whether `value`
// is `undefined` on the very first render, and warns (loudly, in a
// dev-overlay that blocks the rest of the form) if that ever flips later.
// Our fields default to "" (nothing chosen yet), which is falsy — so
// `field.value || undefined` looked reasonable but actually IS undefined
// on the first render, then becomes a real string the moment something is
// picked. These sentinels keep the Select's `value` prop always-defined
// (never undefined) so it's controlled from render one onward.
const TYPE_UNSET_SENTINEL = "__unset_type__";
const MEMBER_UNSET_SENTINEL = "__unset_member__";
const TEAM_UNSET_SENTINEL = "__unset_team__";

function FileField({
  label,
  teamId,
  path,
  onUploaded,
  accept,
}: {
  label: string;
  teamId: string;
  path: string;
  onUploaded: (path: string) => void;
  accept: string;
}) {
  const [isUploading, setIsUploading] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const uploadedPath = await uploadEngagementFile(teamId, file);
      onUploaded(uploadedPath);
      toast.success(`${label} uploaded`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to upload ${label}`);
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <FormLabel>{label}</FormLabel>
      <Input type="file" accept={accept} onChange={handleFile} disabled={isUploading} />
      {isUploading && <p className="text-muted-foreground text-xs">Uploading…</p>}
      {!isUploading && path && <p className="text-xs text-success">Uploaded ✓</p>}
    </div>
  );
}

export function AddMeetingDialog({
  teamId,
  members,
  synergyTeams = [],
  meeting,
  existingScreenshots,
  existingAttendance,
  requireOverrideReason = false,
  trigger,
}: {
  teamId: string;
  members: { id: string; full_name: string }[];
  // Who a Synergy Meet can be held with: teams as "Team Leader · Team Name ·
  // Department" (this team is filtered out here), then PM Managers.
  synergyTeams?: { id: string; label: string; kind: "team" | "pm_manager" }[];
  // When provided, the dialog edits this meeting instead of creating a new
  // one — same form, different submit target.
  meeting?: Tables<"engagement_meetings">;
  existingScreenshots?: Tables<"engagement_meeting_screenshots">[];
  existingAttendance?: Tables<"engagement_attendance">[];
  // True when the actor isn't the meeting's own Senior Manager (a
  // leadership override), so a reason must be collected and sent along.
  requireOverrideReason?: boolean;
  trigger?: React.ReactElement;
}) {
  const isEditing = !!meeting;
  const [open, setOpen] = useState(false);
  const [screenshotPaths, setScreenshotPaths] = useState<string[]>(
    (existingScreenshots ?? []).map((s) => s.file_url),
  );
  const [overrideReason, setOverrideReason] = useState("");
  const router = useRouter();
  const attendanceByMember = new Map((existingAttendance ?? []).map((a) => [a.team_member_id, a.status]));
  const isPresetType = (t: string) => (ENGAGEMENT_TYPES as readonly string[]).includes(t);
  const [showCustomType, setShowCustomType] = useState(
    !!meeting?.engagement_type && !isPresetType(meeting.engagement_type),
  );
  const form = useForm<EngagementMeetingFormValues>({
    resolver: zodResolver(engagementMeetingFormSchema),
    defaultValues: meeting
      ? {
          team_id: teamId,
          meeting_date: meeting.meeting_date,
          meeting_time: meeting.meeting_time ?? "",
          engagement_type: meeting.engagement_type ?? "",
          agenda: meeting.agenda ?? "",
          qualitative_feedback: meeting.qualitative_feedback ?? "",
          agenda_image_path: meeting.agenda_image_url ?? "",
          presentation_path: meeting.presentation_url ?? "",
          mom_path: meeting.mom_url ?? "",
          screenshot_paths: (existingScreenshots ?? []).map((s) => s.file_url),
          attendance: Object.fromEntries(
            members.map((m) => [m.id, attendanceByMember.get(m.id) ?? "present"]),
          ),
          o2o_member_id:
            meeting.engagement_type === "O2O" ? (existingAttendance?.[0]?.team_member_id ?? "") : "",
          synergy_with: meeting.synergy_team_id ?? meeting.synergy_user_id ?? "",
        }
      : {
          team_id: teamId,
          meeting_date: new Date().toISOString().slice(0, 10),
          meeting_time: "",
          engagement_type: "",
          agenda: "",
          qualitative_feedback: "",
          agenda_image_path: "",
          presentation_path: "",
          mom_path: "",
          screenshot_paths: [],
          attendance: Object.fromEntries(members.map((m) => [m.id, "present" as const])),
          o2o_member_id: "",
          synergy_with: "",
        },
  });
  const isO2O = form.watch("engagement_type") === "O2O";
  const isSynergy = form.watch("engagement_type") === SYNERGY_MEET_TYPE;
  const otherTeams = synergyTeams.filter((t) => t.id !== teamId);
  const synergyGroups = [
    { label: "Teams", options: otherTeams.filter((t) => t.kind === "team") },
    { label: "PM Managers", options: otherTeams.filter((t) => t.kind === "pm_manager") },
  ].filter((g) => g.options.length > 0);

  async function handleScreenshotFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ""; // allow re-selecting the same file(s) later
    if (files.length === 0) return;

    const uploaded: string[] = [];
    const errors: string[] = [];
    for (const file of files) {
      try {
        uploaded.push(await uploadEngagementFile(teamId, file));
      } catch (err) {
        errors.push(err instanceof Error ? err.message : "Unknown error");
      }
    }

    if (uploaded.length > 0) {
      const next = [...screenshotPaths, ...uploaded];
      setScreenshotPaths(next);
      form.setValue("screenshot_paths", next);
      toast.success(`${uploaded.length} screenshot${uploaded.length === 1 ? "" : "s"} uploaded`);
    }
    if (errors.length > 0) {
      toast.error(
        `Failed to upload ${errors.length} screenshot${errors.length === 1 ? "" : "s"}: ${errors[0]}`,
      );
    }
  }

  function removeScreenshot(path: string) {
    const next = screenshotPaths.filter((p) => p !== path);
    setScreenshotPaths(next);
    form.setValue("screenshot_paths", next);
  }

  async function onSubmit(values: EngagementMeetingFormValues) {
    if (requireOverrideReason && !overrideReason.trim()) {
      toast.error("A reason is required when editing another team's meeting");
      return;
    }
    try {
      if (meeting) {
        await updateEngagementMeeting(meeting.id, values, overrideReason || undefined);
        toast.success("Meeting updated");
      } else {
        await createEngagementMeeting(values);
        toast.success("Meeting recorded");
        form.reset();
        setScreenshotPaths([]);
      }
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save meeting");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger ? (
        <DialogTrigger render={trigger} />
      ) : (
        <DialogTrigger render={<Button />}>Record meeting</DialogTrigger>
      )}
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit engagement meeting" : "Record engagement meeting"}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="meeting_date"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Date</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="meeting_time"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Time</FormLabel>
                  <FormControl>
                    <Input type="time" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="engagement_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Type of Engagement</FormLabel>
                  <Select
                    value={showCustomType ? CUSTOM_TYPE_SENTINEL : field.value || TYPE_UNSET_SENTINEL}
                    onValueChange={(v) => {
                      if (v === CUSTOM_TYPE_SENTINEL) {
                        setShowCustomType(true);
                        field.onChange("");
                      } else {
                        setShowCustomType(false);
                        field.onChange(v);
                      }
                    }}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select a type">
                          {(value: string | null) => {
                            if (value === CUSTOM_TYPE_SENTINEL) return "Custom field";
                            if (!value || value === TYPE_UNSET_SENTINEL) return "Select a type";
                            return value;
                          }}
                        </SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {ENGAGEMENT_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                      <SelectItem value={CUSTOM_TYPE_SENTINEL}>Custom field</SelectItem>
                    </SelectContent>
                  </Select>
                  {showCustomType && (
                    <FormControl>
                      <Input placeholder="Enter a custom type" {...field} />
                    </FormControl>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />
            {isO2O && (
              <FormField
                control={form.control}
                name="o2o_member_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Whose O2O was it?</FormLabel>
                    <Select
                      value={field.value || MEMBER_UNSET_SENTINEL}
                      onValueChange={(v) => field.onChange(v === MEMBER_UNSET_SENTINEL ? "" : v)}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Select a Junior Manager">
                            {(value: string | null) =>
                              members.find((m) => m.id === value)?.full_name ?? "Select a Junior Manager"
                            }
                          </SelectValue>
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {members.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.full_name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {isSynergy && (
              <FormField
                control={form.control}
                name="synergy_with"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Who was the Synergy Meet with?</FormLabel>
                    <Select
                      value={field.value || TEAM_UNSET_SENTINEL}
                      onValueChange={(v) => field.onChange(v === TEAM_UNSET_SENTINEL ? "" : v)}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Select a team or PM Manager">
                            {(value: string | null) =>
                              otherTeams.find((t) => t.id === value)?.label ?? "Select a team or PM Manager"
                            }
                          </SelectValue>
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {synergyGroups.map((g) => (
                          <SelectGroup key={g.label}>
                            <SelectLabel>{g.label}</SelectLabel>
                            {g.options.map((t) => (
                              <SelectItem key={t.id} value={t.id}>
                                {t.label}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <FormField
              control={form.control}
              name="agenda"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{isO2O ? "O2O Summary" : "Agenda notes (optional)"}</FormLabel>
                  <FormControl>
                    <Textarea {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {!isO2O && (
              <FormField
                control={form.control}
                name="qualitative_feedback"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Qualitative Feedback</FormLabel>
                    <FormControl>
                      <Textarea {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {!isO2O && (
              <>
                <FormField
                  control={form.control}
                  name="agenda_image_path"
                  render={({ field }) => (
                    <FormItem>
                      <FileField
                        label="Agenda picture (required)"
                        teamId={teamId}
                        path={field.value ?? ""}
                        accept="image/*"
                        onUploaded={(path) => field.onChange(path)}
                      />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="presentation_path"
                  render={({ field }) => (
                    <FormItem>
                      <FileField
                        label="Presentation (required)"
                        teamId={teamId}
                        path={field.value ?? ""}
                        accept="application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-powerpoint"
                        onUploaded={(path) => field.onChange(path)}
                      />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="mom_path"
                  render={({ field }) => (
                    <FormItem>
                      <FileField
                        label="Minutes of Meeting (optional, recommended)"
                        teamId={teamId}
                        path={field.value ?? ""}
                        accept="application/pdf,image/*"
                        onUploaded={(path) => field.onChange(path)}
                      />
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            )}

            <div className="space-y-1.5">
              <FormLabel>
                {isO2O ? "Screenshots / pictures from O2O (required, at least 1)" : "Screenshots / pictures from the meet (required, at least 1)"}
              </FormLabel>
              <Input type="file" accept="image/*" multiple onChange={handleScreenshotFiles} />
              {screenshotPaths.length > 0 && (
                <ul className="space-y-1">
                  {screenshotPaths.map((path) => (
                    <li key={path} className="flex items-center justify-between text-xs">
                      <span className="text-success">{path.split("/").pop()}</span>
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => removeScreenshot(path)}
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {form.formState.errors.screenshot_paths && (
                <p className="text-destructive text-sm">{form.formState.errors.screenshot_paths.message}</p>
              )}
            </div>

            {!isO2O && (
            <FormItem>
              <FormLabel>Attendance</FormLabel>
              <div className="space-y-2">
                {members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2">
                    <span className="text-sm">{m.full_name}</span>
                    <Select
                      value={form.watch(`attendance.${m.id}`)}
                      onValueChange={(v) => v && form.setValue(`attendance.${m.id}`, v as never)}
                    >
                      <SelectTrigger className="w-48">
                        <SelectValue placeholder="Status">
                          {(value: string | null) =>
                            value
                              ? MEETING_ATTENDANCE_LABELS[value as keyof typeof MEETING_ATTENDANCE_LABELS]
                              : "Status"
                          }
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {MEETING_ATTENDANCE_STATUSES.map((status) => (
                          <SelectItem key={status} value={status}>
                            {MEETING_ATTENDANCE_LABELS[status]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </FormItem>
            )}

            {requireOverrideReason && (
              <FormItem>
                <FormLabel>Reason for editing this team&apos;s meeting</FormLabel>
                <FormControl>
                  <Textarea
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Required when leadership edits a Team Leader's record"
                  />
                </FormControl>
              </FormItem>
            )}

            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Saving..." : isEditing ? "Save changes" : "Record"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
