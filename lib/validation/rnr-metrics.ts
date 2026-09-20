import { z } from "zod";

export const rnrMetricTabFormSchema = z.object({
  label: z.string().trim().min(1, "Tab label is required").max(50),
});

export type RnrMetricTabFormValues = z.infer<typeof rnrMetricTabFormSchema>;

export const rnrMetricBandSchema = z.object({
  points: z.number().int().min(0, "Points must be 0 or more"),
  label: z.string().trim().min(1, "Criteria is required").max(150),
});

export type RnrMetricBandValues = z.infer<typeof rnrMetricBandSchema>;

export const rnrMetricParameterFormSchema = z.object({
  tab_id: z.string().uuid(),
  name: z.string().trim().min(1, "Parameter name is required").max(150),
  bands: z.array(rnrMetricBandSchema).min(1, "Add at least one scale/criteria row"),
  max_points: z.number().int().min(0, "Max points must be 0 or more"),
  source_note: z.string().trim().max(300).optional().or(z.literal("")),
});

export type RnrMetricParameterFormValues = z.infer<typeof rnrMetricParameterFormSchema>;
