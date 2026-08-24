import { z } from "zod";

// "February 2022" through "August 2028" — AIESEC recruitment cycles run
// twice a year, Feb and Aug intakes.
export const RECRUITMENT_CYCLES: string[] = (() => {
  const cycles: string[] = [];
  for (let year = 2022; year <= 2028; year++) {
    cycles.push(`February ${year}`, `August ${year}`);
  }
  return cycles;
})();

export const PREVIOUS_ROLES = ["Senior Manager", "Junior Manager", "N/A"] as const;

export const personalDetailsFormSchema = z.object({
  nickname: z.string().trim().max(100).optional().or(z.literal("")),
  recruitment_cycle: z.string().trim().max(50).optional().or(z.literal("")),
  previous_department: z.string().trim().max(100).optional().or(z.literal("")),
  previous_role: z.string().trim().max(100).optional().or(z.literal("")),
  alternate_email: z.string().trim().email().optional().or(z.literal("")),
  birth_date: z.string().optional().or(z.literal("")),
  tshirt_size: z.string().trim().max(10).optional().or(z.literal("")),
  college: z.string().trim().max(150).optional().or(z.literal("")),
  year_of_studies: z.string().trim().max(50).optional().or(z.literal("")),
  area_of_study: z.string().trim().max(150).optional().or(z.literal("")),
  instagram: z.string().trim().max(100).optional().or(z.literal("")),
  conferences_attended: z.string().trim().max(500).optional().or(z.literal("")),
  exchange: z.string().trim().max(200).optional().or(z.literal("")),
  countries_visited: z.string().trim().max(500).optional().or(z.literal("")),
});

export type PersonalDetailsFormValues = z.infer<typeof personalDetailsFormSchema>;

export const avatarFormSchema = z.object({
  avatar_url: z.string().trim().url().max(2000).optional().or(z.literal("")),
});

export type AvatarFormValues = z.infer<typeof avatarFormSchema>;
