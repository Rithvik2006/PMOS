"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  attendanceFormSchema,
  type AttendanceFormValues,
  ATTENDANCE_STATUSES,
  ATTENDANCE_STATUS_LABELS,
} from "@/lib/validation/attendance";
import { createAttendance } from "@/lib/actions/attendance";
import { uploadEngagementFile } from "@/lib/storage";

type Subject = { id: string; full_name: string; teamId: string };

export function AttendanceDialog({
  jmSubjects,
  smSubjects,
}: {
  jmSubjects: Subject[];
  smSubjects: Subject[];
}) {
  const [open, setOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [filePath, setFilePath] = useState<string | null>(null);
  const router = useRouter();
  const form = useForm<AttendanceFormValues>({
    resolver: zodResolver(attendanceFormSchema),
    defaultValues: {
      subject_type: "jm",
      team_member_id: undefined,
      user_id: undefined,
      event_date: new Date().toISOString().slice(0, 10),
      event_name: "",
      status: "present",
      remarks: "",
      file_path: "",
    },
  });

  const subjectType = form.watch("subject_type");
  const options = subjectType === "jm" ? jmSubjects : smSubjects;
  const selectedId = subjectType === "jm" ? form.watch("team_member_id") : form.watch("user_id");

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const teamId = options.find((o) => o.id === selectedId)?.teamId;
    if (!teamId) {
      toast.error("Select who this record is for before attaching a file");
      e.target.value = "";
      return;
    }
    setIsUploading(true);
    try {
      const path = await uploadEngagementFile(teamId, file);
      setFilePath(path);
      form.setValue("file_path", path);
      toast.success("File uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload file");
    } finally {
      setIsUploading(false);
    }
  }

  async function onSubmit(values: AttendanceFormValues) {
    try {
      await createAttendance(values);
      toast.success("Attendance recorded");
      setOpen(false);
      setFilePath(null);
      form.reset({
        subject_type: values.subject_type,
        team_member_id: undefined,
        user_id: undefined,
        event_date: values.event_date,
        event_name: "",
        status: "present",
        remarks: "",
        file_path: "",
      });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to record attendance");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger>
        <Button>Record attendance</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Record attendance</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="subject_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Who is this for?</FormLabel>
                  <Select
                    value={field.value}
                    onValueChange={(v) => {
                      field.onChange(v);
                      form.setValue("team_member_id", undefined);
                      form.setValue("user_id", undefined);
                    }}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue>
                          {(value: string | null) =>
                            value === "sm" ? "Senior Manager" : "Junior Manager"
                          }
                        </SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="jm">Junior Manager</SelectItem>
                      <SelectItem value="sm">Senior Manager</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name={subjectType === "jm" ? "team_member_id" : "user_id"}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{subjectType === "jm" ? "Junior Manager" : "Senior Manager"}</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select person">
                          {(value: string | null) =>
                            options.find((o) => o.id === value)?.full_name ?? "Select person"
                          }
                        </SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {options.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.full_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="event_date"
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
              name="event_name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Meeting / Event</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="status"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Status</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue>
                          {(value: (typeof ATTENDANCE_STATUSES)[number] | null) =>
                            value ? ATTENDANCE_STATUS_LABELS[value] : "Select status"
                          }
                        </SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {ATTENDANCE_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {ATTENDANCE_STATUS_LABELS[s]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="remarks"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Remarks (optional)</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="space-y-1.5">
              <FormLabel>Evidence file / photo (optional)</FormLabel>
              <Input type="file" onChange={handleFile} disabled={isUploading || !selectedId} />
              {isUploading && <p className="text-muted-foreground text-xs">Uploading…</p>}
              {!isUploading && filePath && (
                <p className="text-xs text-green-600 dark:text-green-400">Uploaded ✓</p>
              )}
            </div>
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
