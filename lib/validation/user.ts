import { z } from "zod";

// Creatable via the org-wide Users page. Junior Manager logins are created
// from a Senior Manager's own team page instead (they need a team_member_id
// link this form doesn't collect).
export const USER_ROLES = [
  "administrator",
  "lcp",
  "vice_president",
  "pm_manager",
  "senior_manager",
] as const;

// Junior Manager rows can still be *edited* (name/email/department/active)
// from the Users page, so the update schema's role enum must accept it —
// the edit UI keeps their role field read-only rather than offering it as
// a destination for other roles (switching would violate the DB's
// role/team_member_id pairing constraint).
export const EDITABLE_USER_ROLES = [...USER_ROLES, "junior_manager"] as const;

const userFieldsSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(150),
  email: z.string().trim().email("Enter a valid email address"),
  role: z.enum(USER_ROLES),
  department_id: z.string().uuid().nullable(),
  // Only meaningful when role = vice_president: departments beyond their
  // primary one (department_id above). Every other role covers exactly
  // their primary department, same as before this feature existed.
  extra_department_ids: z.array(z.string().uuid()),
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

export const updateUserFormSchema = userFieldsSchema
  .partial()
  .extend({
    id: z.string().uuid(),
    is_active: z.boolean().optional(),
    role: z.enum(EDITABLE_USER_ROLES).optional(),
  });

export type UpdateUserFormValues = z.infer<typeof updateUserFormSchema>;

export const setPasswordFormSchema = z.object({
  id: z.string().uuid(),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export type SetPasswordFormValues = z.infer<typeof setPasswordFormSchema>;

export const changeOwnPasswordSchema = z.object({
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export type ChangeOwnPasswordValues = z.infer<typeof changeOwnPasswordSchema>;

// Bulk CSV import only accepts these three roles — administrator/pm_manager
// accounts are sensitive enough that we still want them created one at a
// time through the regular dialog.
export const BULK_IMPORT_ROLES = ["vice_president", "lcp", "senior_manager"] as const;

const BULK_ROLE_LABELS: Record<string, (typeof BULK_IMPORT_ROLES)[number]> = {
  vice_president: "vice_president",
  "vice president": "vice_president",
  vp: "vice_president",
  lcp: "lcp",
  "local committee president": "lcp",
  senior_manager: "senior_manager",
  "senior manager": "senior_manager",
  "senior manager / team leader": "senior_manager",
  sm: "senior_manager",
};

export function resolveBulkImportRole(raw: string): (typeof BULK_IMPORT_ROLES)[number] | null {
  return BULK_ROLE_LABELS[raw.trim().toLowerCase()] ?? null;
}

// Raw shape of one parsed CSV row, before department/reports-to names are
// resolved to ids and a password is generated.
export const bulkImportRowSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(150),
  email: z.string().trim().email("Enter a valid email address"),
  role: z.string().trim().min(1, "Role is required"),
  department: z.string().trim().optional().or(z.literal("")),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  reports_to_email: z.string().trim().optional().or(z.literal("")),
});

export type BulkImportRow = z.infer<typeof bulkImportRowSchema>;

// The day they actually left — may be in the past (recorded after the
// fact), but not in the future. Drives membership growth.
const effectiveDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date")
  .refine((d) => d <= new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), "Date can't be in the future");

export const terminateUserFormSchema = z.object({
  reason: z.string().trim().min(3, "A reason is required").max(500),
  effective_date: effectiveDateSchema,
});

export type TerminateUserFormValues = z.infer<typeof terminateUserFormSchema>;

// Resignation is self-explanatory (they chose to leave), so unlike
// terminateUserFormSchema a reason/note is optional here — just a place to
// record something like a last working day if it's useful.
export const resignUserFormSchema = z.object({
  note: z.string().trim().max(500).optional().or(z.literal("")),
  effective_date: effectiveDateSchema,
});

export type ResignUserFormValues = z.infer<typeof resignUserFormSchema>;

export type BulkImportResult = {
  row: number;
  full_name: string;
  email: string;
  status: "success" | "error";
  generated_password?: string;
  error_message?: string;
};
