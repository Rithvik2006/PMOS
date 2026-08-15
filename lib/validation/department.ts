import { z } from "zod";

export const DEPARTMENT_TYPES = ["front_office", "back_office", "people_management"] as const;

export const DEPARTMENT_TYPE_LABELS: Record<(typeof DEPARTMENT_TYPES)[number], string> = {
  front_office: "Front Office",
  back_office: "Back Office",
  people_management: "People Management",
};

export const departmentFormSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  department_type: z.enum(DEPARTMENT_TYPES),
});

export type DepartmentFormValues = z.infer<typeof departmentFormSchema>;
