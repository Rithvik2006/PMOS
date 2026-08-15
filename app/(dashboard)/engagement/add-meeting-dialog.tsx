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
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  engagementMeetingFormSchema,
  type EngagementMeetingFormValues,
  MEETING_ATTENDANCE_STATUSES,
  MEETING_ATTENDANCE_LABELS,
} from "@/lib/validation/engagement";
import { createEngagementMeeting } from "@/lib/actions/engagement";
import { uploadEngagementFile } from "@/lib/storage";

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
      {!isUploading && path && <p className="text-xs text-green-600 dark:text-green-400">Uploaded ✓</p>}
    </div>
  );
}

export function AddMeetingDialog({
  teamId,
  members,
}: {
  teamId: string;
  members: { id: string; full_name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [screenshotPaths, setScreenshotPaths] = useState<string[]>([]);
  const router = useRouter();
  const form = useForm<EngagementMeetingFormValues>({
    resolver: zodResolver(engagementMeetingFormSchema),
    defaultValues: {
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
    },
  });

  async function handleScreenshotFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const path = await uploadEngagementFile(teamId, file);
      const next = [...screenshotPaths, path];
      setScreenshotPaths(next);
      form.setValue("screenshot_paths", next);
      toast.success("Screenshot uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload screenshot");
    }
  }

  function removeScreenshot(path: string) {
    const next = screenshotPaths.filter((p) => p !== path);
    setScreenshotPaths(next);
    form.setValue("screenshot_paths", next);
  }

  async function onSubmit(values: EngagementMeetingFormValues) {
    try {
      await createEngagementMeeting(values);
      toast.success("Meeting recorded");
      setOpen(false);
      form.reset();
      setScreenshotPaths([]);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to record meeting");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger>
        <Button>Record meeting</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Record engagement meeting</DialogTitle>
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
                  <FormControl>
                    <Input placeholder="e.g. Weekly sync, 1:1" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="agenda"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Agenda notes (optional)</FormLabel>
                  <FormControl>
                    <Textarea {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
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

            <FormField
              control={form.control}
              name="agenda_image_path"
              render={({ field }) => (
                <FormItem>
                  <FileField
                    label="Agenda picture (required)"
                    teamId={teamId}
                    path={field.value}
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
                    path={field.value}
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

            <div className="space-y-1.5">
              <FormLabel>Screenshots / pictures from the meet (required, at least 1)</FormLabel>
              <Input type="file" accept="image/*" onChange={handleScreenshotFile} />
              {screenshotPaths.length > 0 && (
                <ul className="space-y-1">
                  {screenshotPaths.map((path) => (
                    <li key={path} className="flex items-center justify-between text-xs">
                      <span className="text-green-600 dark:text-green-400">{path.split("/").pop()}</span>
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

            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Saving..." : "Record"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
