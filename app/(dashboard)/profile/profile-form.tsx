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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  personalDetailsFormSchema,
  type PersonalDetailsFormValues,
  RECRUITMENT_CYCLES,
  PREVIOUS_ROLES,
} from "@/lib/validation/personal-details";
import { upsertOwnPersonalDetails } from "@/lib/actions/personal-details";
import type { Tables } from "@/lib/types/database.types";

const TEXT_FIELDS: { name: keyof PersonalDetailsFormValues; label: string; type?: string }[] = [
  { name: "nickname", label: "Nickname" },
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
  departments,
}: {
  existing: Tables<"personal_details"> | null;
  departments: { id: string; name: string }[];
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
          <FormField
            control={form.control}
            name="recruitment_cycle"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Recruitment Cycle</FormLabel>
                <Select value={field.value} onValueChange={(v) => field.onChange(v ?? "")}>
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select a cycle">
                        {(value: string | null) => value || "Select a cycle"}
                      </SelectValue>
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {RECRUITMENT_CYCLES.map((cycle) => (
                      <SelectItem key={cycle} value={cycle}>
                        {cycle}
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
            name="previous_department"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Previous Department</FormLabel>
                <Select value={field.value} onValueChange={(v) => field.onChange(v ?? "")}>
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select a department">
                        {(value: string | null) => value || "Select a department"}
                      </SelectValue>
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {departments.map((d) => (
                      <SelectItem key={d.id} value={d.name}>
                        {d.name}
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
            name="previous_role"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Previous Role</FormLabel>
                <Select value={field.value} onValueChange={(v) => field.onChange(v ?? "")}>
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select a role">
                        {(value: string | null) => value || "Select a role"}
                      </SelectValue>
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {PREVIOUS_ROLES.map((role) => (
                      <SelectItem key={role} value={role}>
                        {role}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          {TEXT_FIELDS.map(({ name, label, type }) => (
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
