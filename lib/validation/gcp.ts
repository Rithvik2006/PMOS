import { z } from "zod";

export const gcpFormSchema = z.object({
  gcp_date: z.string().min(1, "Date is required"),
  gcp_name: z.string().trim().min(2, "GCP name is required").max(200),
  about: z.string().trim().max(2000).optional().or(z.literal("")),
  problem: z.string().trim().max(2000).optional().or(z.literal("")),
  explanation: z.string().trim().max(4000).optional().or(z.literal("")),
  drive_link: z.string().trim().url("Enter a valid URL").optional().or(z.literal("")),
  additional_info: z.string().trim().max(2000).optional().or(z.literal("")),
});

export type GcpFormValues = z.infer<typeof gcpFormSchema>;
