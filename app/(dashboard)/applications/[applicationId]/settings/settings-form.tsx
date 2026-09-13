"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { applicationFormSchema, type ApplicationFormValues } from "@/lib/validation/applications";
import { updateApplication, deleteApplication } from "@/lib/actions/applications";
import { istInputToISOString, isoToISTInputValue } from "@/lib/date";
import { ApplicationFormFields } from "../../application-dialogs";
import type { Tables } from "@/lib/types/database.types";

export function ApplicationSettingsForm({ application }: { application: Tables<"applications"> }) {
  const router = useRouter();
  const form = useForm<ApplicationFormValues>({
    resolver: zodResolver(applicationFormSchema),
    defaultValues: {
      title: application.title,
      description: application.description ?? "",
      start_at: isoToISTInputValue(application.start_at),
      end_at: isoToISTInputValue(application.end_at),
      is_published: application.is_published,
      allow_multiple_submissions: application.allow_multiple_submissions,
      max_submissions_per_person: application.max_submissions_per_person,
      allow_edit_after_submit: application.allow_edit_after_submit,
    },
  });

  async function onSubmit(values: ApplicationFormValues) {
    try {
      await updateApplication(application.id, {
        ...values,
        start_at: istInputToISOString(values.start_at),
        end_at: istInputToISOString(values.end_at),
      });
      toast.success("Settings saved");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save settings");
    }
  }

  async function handleDelete() {
    if (!window.confirm("Permanently delete this application and all its responses?")) return;
    try {
      await deleteApplication(application.id);
      toast.success("Application deleted");
      router.push("/applications");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete");
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <ApplicationFormFields form={form} />
        <div className="flex items-center justify-between pt-2">
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving..." : "Save changes"}
          </Button>
          <Button type="button" variant="destructive" onClick={handleDelete}>
            Delete application
          </Button>
        </div>
      </form>
    </Form>
  );
}
