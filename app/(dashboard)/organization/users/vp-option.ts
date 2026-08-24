import type { Tables } from "@/lib/types/database.types";

// A Vice President with their full department coverage (primary +
// extras from user_departments) resolved — used everywhere a VP is offered
// as an option (Create/Edit User's "reports to", Hierarchy reassignment)
// so eligibility checks can test membership instead of exact equality.
export type VicePresidentOption = Tables<"users"> & { departmentIds: string[] };
