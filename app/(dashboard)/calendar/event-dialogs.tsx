"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { X } from "lucide-react";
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
  calendarEventFormSchema,
  type CalendarEventFormValues,
  EVENT_MODES,
  EVENT_MODE_LABELS,
  EVENT_MODE_LOCATION_LABEL,
  GENERAL_EVENT_VISIBILITIES,
  EVENT_VISIBILITY_LABELS,
  SM_EVENT_VISIBILITIES,
  REMINDER_OPTIONS,
  type EventMode,
  type EventVisibility,
} from "@/lib/validation/calendar";
import { createCalendarEvent, updateCalendarEvent } from "@/lib/actions/calendar";
import type { Database } from "@/lib/types/database.types";
import type { SessionTarget } from "@/lib/pdp-tribes/access";

type Role = Database["public"]["Enums"]["user_role"];

// Shared by AddEventDialog and EditEventDialog — everything except the
// custom-questions list, which only makes sense at creation time (editing
// existing questions isn't supported yet).
const targetKey = (categoryId?: string, subcategoryId?: string) =>
  subcategoryId ? `subcategory:${subcategoryId}` : categoryId ? `category:${categoryId}` : "";

// A session targets exactly one of a category or a subcategory.
function setTarget(form: UseFormReturn<CalendarEventFormValues>, t: SessionTarget) {
  form.setValue("pdp_category_id", t.kind === "category" ? t.id : "");
  form.setValue("pdp_subcategory_id", t.kind === "subcategory" ? t.id : "", { shouldValidate: true });
}

// Senior Managers share with themselves or their team; everyone else gets
// the general audiences. Anyone who can schedule for a PDP tribe also gets
// "A PDP tribe".
function visibilityOptionsFor(role: Role, tribes: SessionTarget[]): EventVisibility[] {
  const base: EventVisibility[] = role === "senior_manager" ? SM_EVENT_VISIBILITIES : GENERAL_EVENT_VISIBILITIES;
  return tribes.length > 0 ? [...base, "pdp_tribe"] : base;
}

function EventFormFields({
  form,
  visibilityOptions,
  tribes,
}: {
  form: UseFormReturn<CalendarEventFormValues>;
  visibilityOptions: readonly EventVisibility[];
  tribes: SessionTarget[];
}) {
  const mode = form.watch("mode");
  const visibility = form.watch("visibility");

  return (
    <>
      <FormField
        control={form.control}
        name="title"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Title</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="description"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Description (optional)</FormLabel>
            <FormControl>
              <Textarea {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <div className="grid grid-cols-2 gap-4">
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
          name="event_time"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Time (optional)</FormLabel>
              <FormControl>
                <Input type="time" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <FormField
        control={form.control}
        name="mode"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Where is it happening?</FormLabel>
            <Select
              value={field.value}
              onValueChange={(v) => {
                if (!v) return;
                field.onChange(v);
                form.setValue("location_detail", "");
              }}
            >
              <FormControl>
                <SelectTrigger className="w-full min-w-0">
                  <SelectValue className="min-w-0 truncate">
                    {(value: EventMode | null) => (value ? EVENT_MODE_LABELS[value] : "Select")}
                  </SelectValue>
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {EVENT_MODES.map((m) => (
                  <SelectItem key={m} value={m}>
                    {EVENT_MODE_LABELS[m]}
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
        name="location_detail"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{EVENT_MODE_LOCATION_LABEL[mode]}</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="visibility"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Who can see this?</FormLabel>
            <Select
              value={field.value}
              onValueChange={(v) => {
                if (!v) return;
                field.onChange(v);
                if (v === "pdp_tribe" && !form.getValues("pdp_subcategory_id") && !form.getValues("pdp_category_id") && tribes.length === 1) {
                  setTarget(form, tribes[0]);
                }
              }}
            >
              <FormControl>
                <SelectTrigger className="w-full min-w-0">
                  <SelectValue className="min-w-0 truncate">
                    {(value: EventVisibility | null) => (value ? EVENT_VISIBILITY_LABELS[value] : "Select")}
                  </SelectValue>
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {visibilityOptions.map((v) => (
                  <SelectItem key={v} value={v}>
                    {EVENT_VISIBILITY_LABELS[v]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />
      {visibility === "pdp_tribe" && (
        <FormField
          control={form.control}
          name="pdp_subcategory_id"
          render={() => {
            const current = targetKey(form.watch("pdp_category_id"), form.watch("pdp_subcategory_id"));
            return (
              <FormItem>
                <FormLabel>For which tribe?</FormLabel>
                <Select
                  value={current}
                  onValueChange={(v) => {
                    const t = tribes.find((x) => `${x.kind}:${x.id}` === v);
                    if (t) setTarget(form, t);
                  }}
                >
                  <FormControl>
                    <SelectTrigger className="w-full min-w-0">
                      <SelectValue className="min-w-0 truncate">
                        {(value: string | null) =>
                          tribes.find((t) => `${t.kind}:${t.id}` === value)?.title ?? "Choose a category or subcategory"
                        }
                      </SelectValue>
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {tribes.map((t) => (
                      <SelectItem key={`${t.kind}:${t.id}`} value={`${t.kind}:${t.id}`}>
                        {t.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-muted-foreground text-xs">
                  A whole category reaches every Junior Manager enrolled in any of its subcategories; a subcategory reaches
                  just its own. Only they and their responsibles see it, get a notification and can RSVP; mark who came
                  from the Sessions page.
                </p>
                <FormMessage />
              </FormItem>
            );
          }}
        />
      )}
      <FormField
        control={form.control}
        name="remind_before_minutes"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Reminder</FormLabel>
            <Select
              value={field.value === null ? "none" : String(field.value)}
              onValueChange={(v) => {
                const opt = REMINDER_OPTIONS.find((o) => o.value === v);
                field.onChange(opt?.minutes ?? null);
              }}
            >
              <FormControl>
                <SelectTrigger className="w-full min-w-0">
                  <SelectValue className="min-w-0 truncate">
                    {(value: string | null) =>
                      REMINDER_OPTIONS.find((o) => o.value === value)?.label ?? "No reminder"
                    }
                  </SelectValue>
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {REMINDER_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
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
        name="form_link"
        render={({ field }) => (
          <FormItem>
            <FormLabel>RSVP form link (optional)</FormLabel>
            <FormControl>
              <Input placeholder="https://forms.google.com/..." {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}

export function AddEventDialog({
  role,
  defaultDate,
  tribes,
  defaultTarget,
  triggerLabel = "Add event",
}: {
  role: Role;
  defaultDate?: string;
  tribes: SessionTarget[];
  // Opened from a Sessions page: start as a session for that category or
  // subcategory.
  defaultTarget?: SessionTarget;
  triggerLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const visibilityOptions = visibilityOptionsFor(role, tribes);
  const initialDate = defaultDate ?? new Date().toISOString().slice(0, 10);

  const form = useForm<CalendarEventFormValues>({
    resolver: zodResolver(calendarEventFormSchema),
    defaultValues: {
      title: "",
      description: "",
      mode: "offline",
      location_detail: "",
      event_date: initialDate,
      event_time: "",
      visibility: defaultTarget ? "pdp_tribe" : role === "senior_manager" ? "only_me" : "all_departments",
      pdp_category_id: defaultTarget?.kind === "category" ? defaultTarget.id : "",
      pdp_subcategory_id: defaultTarget?.kind === "subcategory" ? defaultTarget.id : "",
      remind_before_minutes: null,
      form_link: "",
      questions: [],
    },
  });

  const [questions, setQuestions] = useState<string[]>([]);

  function addQuestion() {
    setQuestions((prev) => [...prev, ""]);
  }
  function updateQuestion(i: number, value: string) {
    setQuestions((prev) => prev.map((q, idx) => (idx === i ? value : q)));
  }
  function removeQuestion(i: number) {
    setQuestions((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function onSubmit(values: CalendarEventFormValues) {
    try {
      await createCalendarEvent({
        ...values,
        questions: questions.map((q) => q.trim()).filter(Boolean),
      });
      toast.success("Event added");
      setOpen(false);
      form.reset();
      setQuestions([]);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add event");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>{triggerLabel}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-x-hidden overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add calendar event</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <EventFormFields form={form} visibilityOptions={visibilityOptions} tribes={tribes} />
            <div className="space-y-2">
              <FormLabel>Custom RSVP questions (optional)</FormLabel>
              <p className="text-muted-foreground text-xs">
                Team Leaders answer Yes/No for each Junior Manager alongside attending/not attending — e.g.
                &quot;Did they fill the RSVP form?&quot;
              </p>
              {questions.map((q, i) => (
                <div key={i} className="flex gap-2">
                  <Input
                    value={q}
                    onChange={(e) => updateQuestion(i, e.target.value)}
                    placeholder="Did they fill the RSVP form?"
                  />
                  <Button type="button" variant="outline" size="icon" onClick={() => removeQuestion(i)}>
                    <X className="size-4" />
                  </Button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={addQuestion}>
                Add question
              </Button>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Adding..." : "Add event"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function EditEventDialog({
  eventId,
  role,
  tribes,
  defaultValues,
}: {
  eventId: string;
  role: Role;
  tribes: SessionTarget[];
  defaultValues: CalendarEventFormValues;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const visibilityOptions = visibilityOptionsFor(role, tribes);

  const form = useForm<CalendarEventFormValues>({
    resolver: zodResolver(calendarEventFormSchema),
    defaultValues,
  });

  async function onSubmit(values: CalendarEventFormValues) {
    try {
      await updateCalendarEvent(eventId, values);
      toast.success("Event updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update event");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) form.reset(defaultValues);
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" />}>Edit</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-x-hidden overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit calendar event</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <EventFormFields form={form} visibilityOptions={visibilityOptions} tribes={tribes} />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Saving..." : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
