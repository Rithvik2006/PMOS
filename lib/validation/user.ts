import { z } from "zod";

export const USER_ROLES = [
  "administrator",
  "lcp",
  "vice_president",
  "pm_manager",
  "senior_manager",
] as const;

const userFieldsSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(150),
  email: z.string().trim().email("Enter a valid email address"),
  role: z.enum(USER_ROLES),
  department_id: z.string().uuid().nullable(),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  // Only meaningful when role = senior_manager: which VP they report to.
  reports_to_id: z.string().uuid().nullable().optional(),
});

export const createUserFormSchema = userFieldsSchema
  .extend({
    password: z.string().min(8, "Password must be at least 8 characters"),
  })
  .refine((data) => data.role === "administrator" || data.role === "lcp" || !!data.department_id, {
    message: "Department is required for this role",
    path: ["department_id"],
  });

export type CreateUserFormValues = z.infer<typeof createUserFormSchema>;

export const updateUserFormSchema = userFieldsSchema.partial().extend({
  id: z.string().uuid(),
  is_active: z.boolean().optional(),
});

export type UpdateUserFormValues = z.infer<typeof updateUserFormSchema>;

export const setPasswordFormSchema = z.object({
  id: z.string().uuid(),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export type SetPasswordFormValues = z.infer<typeof setPasswordFormSchema>;
