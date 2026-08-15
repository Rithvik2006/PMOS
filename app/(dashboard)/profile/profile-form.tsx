"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  personalDetailsFormSchema,
  type PersonalDetailsFormValues,
} from "@/lib/validation/personal-details";
import { upsertOwnPersonalDetails } from "@/lib/actions/personal-details";
import type { Tables } from "@/lib/types/database.types";

const FIELDS: { name: keyof PersonalDetailsFormValues; label: string; type?: string }[] = [
  { name: "nickname", label: "Nickname" },
  { name: "recruitment_cycle", label: "Recruitment Cycle" },
  { name: "previous_department", label: "Previous Department" },
  { name: "previous_role", label: "Previous Role" },
  { name: "alternate_email", label: "Alternate Email", type: "email" },
  { name: "birth_date", label: "Birth Date", type: "date" },
  { name: "tshirt_size", label: "T-Shirt Size" },
  { name: "college", label: "College" },
  { name: "year_of_studies", label: "Year of Studies" },
  { name: "area_of_study", label: "Area of Study" },
  { name: "instagram", label: "Instagram" },
  { name: "conferences_attended", label: "Conferences Attended" },
  { name: "exchange", label: "Exchange" },
  { name: "countries_visited", label: "Countries Visited" },
];

export function ProfileForm({
  existing,
}: {
  existing: Tables<"personal_details"> | null;
}) {
  const router = useRouter();
  const form = useForm<PersonalDetailsFormValues>({
    resolver: zodResolver(personalDetailsFormSchema),
    defaultValues: {
      nickname: existing?.nickname ?? "",
      recruitment_cycle: existing?.recruitment_cycle ?? "",
      previous_department: existing?.previous_department ?? "",
      previous_role: existing?.previous_role ?? "",
      alternate_email: existing?.alternate_email ?? "",
      birth_date: existing?.birth_date ?? "",
      tshirt_size: existing?.tshirt_size ?? "",
      college: existing?.college ?? "",
      year_of_studies: existing?.year_of_studies ?? "",
      area_of_study: existing?.area_of_study ?? "",
      instagram: existing?.instagram ?? "",
      conferences_attended: existing?.conferences_attended ?? "",
      exchange: existing?.exchange ?? "",
      countries_visited: existing?.countries_visited ?? "",
    },
  });

  async function onSubmit(values: PersonalDetailsFormValues) {
    try {
      await upsertOwnPersonalDetails(values);
      toast.success("Profile saved");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save profile");
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {FIELDS.map(({ name, label, type }) => (
            <FormField
              key={name}
              control={form.control}
              name={name}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{label}</FormLabel>
                  <FormControl>
                    <Input type={type ?? "text"} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ))}
        </div>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? "Saving..." : "Save profile"}
        </Button>
      </form>
    </Form>
  );
}
