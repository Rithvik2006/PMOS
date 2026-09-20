import { z } from "zod";

export const newsletterFormSchema = z.object({
  department_id: z.string().uuid("Select a department"),
  title: z.string().trim().min(2, "Title is required").max(150),
  issue_month: z.string().min(1, "Select a month"),
  thumbnail_url: z.string().url("Upload a thumbnail"),
  pdf_url: z.string().url("Upload the newsletter file"),
});

export type NewsletterFormValues = z.infer<typeof newsletterFormSchema>;
