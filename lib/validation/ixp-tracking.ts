import { z } from "zod";

export const IXP_INTEREST = ["yes", "maybe", "no"] as const;
export const IXP_PROGRAM = ["ogv", "ogt"] as const;

export const ixpTrackingFormSchema = z
  .object({
    team_member_id: z.string().uuid(),
    interest: z.enum(IXP_INTEREST),
    program_type: z.enum(IXP_PROGRAM).nullable(),
    override_reason: z.string().trim().max(1000).optional().or(z.literal("")),
  })
  .refine((data) => data.interest === "no" || !!data.program_type, {
    message: "Select oGV or oGT",
    path: ["program_type"],
  });

export type IxpTrackingFormValues = z.infer<typeof ixpTrackingFormSchema>;
