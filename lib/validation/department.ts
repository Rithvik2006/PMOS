import { z } from "zod";

export const departmentFormSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  is_people_management: z.boolean(),
});

export type DepartmentFormValues = z.infer<typeof departmentFormSchema>;
