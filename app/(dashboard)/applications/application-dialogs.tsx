"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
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
import { applicationFormSchema, type ApplicationFormValues } from "@/lib/validation/applications";
import { createApplication } from "@/lib/actions/applications";
import { istInputToISOString, isoToISTInputValue } from "@/lib/date";

// Shared by the create dialog and the per-application settings page.
export function ApplicationFormFields({ form }: { form: UseFormReturn<ApplicationFormValues> }) {
  const allowMultiple = form.watch("allow_multiple_submissions");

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
          name="start_at"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Opens (IST)</FormLabel>
              <FormControl>
                <Input type="datetime-local" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="end_at"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Closes (IST)</FormLabel>
              <FormControl>
                <Input type="datetime-local" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <FormField
        control={form.control}
        name="is_published"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center gap-2">
            <FormControl>
              <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(!!v)} />
            </FormControl>
            <FormLabel className="!mt-0">Published (visible to Senior/Junior Managers)</FormLabel>
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="allow_multiple_submissions"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center gap-2">
            <FormControl>
              <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(!!v)} />
            </FormControl>
            <FormLabel className="!mt-0">Allow a person to submit more than once</FormLabel>
          </FormItem>
        )}
      />
      {allowMultiple && (
        <FormField
          control={form.control}
          name="max_submissions_per_person"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Max submissions per person (optional — blank = unlimited)</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  min={1}
                  value={field.value ?? ""}
                  onChange={(e) => field.onChange(e.target.value === "" ? null : Number(e.target.value))}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
      <FormField
        control={form.control}
        name="allow_edit_after_submit"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center gap-2">
            <FormControl>
              <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(!!v)} />
            </FormControl>
            <FormLabel className="!mt-0">Allow editing a response after it's submitted</FormLabel>
          </FormItem>
        )}
      />
    </>
  );
}

export function CreateApplicationDialog() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<ApplicationFormValues>({
    resolver: zodResolver(applicationFormSchema),
    defaultValues: {
      title: "",
      description: "",
      start_at: isoToISTInputValue(new Date().toISOString()),
      end_at: "",
      is_published: false,
      allow_multiple_submissions: false,
      max_submissions_per_person: null,
      allow_edit_after_submit: false,
    },
  });

  async function onSubmit(values: ApplicationFormValues) {
    try {
      const application = await createApplication({
        ...values,
        start_at: istInputToISOString(values.start_at),
        end_at: istInputToISOString(values.end_at),
      });
      toast.success("Application created");
      setOpen(false);
      form.reset();
      router.push(`/applications/${application.id}/build`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create application");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>Create application</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create OC/CC application</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <ApplicationFormFields form={form} />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Creating..." : "Create"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
