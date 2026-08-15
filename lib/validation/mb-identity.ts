import { z } from "zod";

export const mbIdentityFormSchema = z.object({
  mb_name: z.string().trim().max(200).optional().or(z.literal("")),
  mb_song: z.string().trim().max(200).optional().or(z.literal("")),
  mb_values: z.string().trim().max(2000).optional().or(z.literal("")),
  mb_goals: z.string().trim().max(2000).optional().or(z.literal("")),
  vision: z.string().trim().max(2000).optional().or(z.literal("")),
  mission: z.string().trim().max(2000).optional().or(z.literal("")),
  mb_picture_url: z.string().trim().max(2000).optional().or(z.literal("")),
});

export type MbIdentityFormValues = z.infer<typeof mbIdentityFormSchema>;
