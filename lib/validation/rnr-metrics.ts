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

export type BulkRnrMetricParameterResult = {
  row: number;
  name: string;
  status: "success" | "error";
  error_message?: string;
};

// One line = one parameter: "Name | Max Points | Bands | Source (optional)"
// Bands: one or more "points:label" pairs separated by ";", e.g.
// "80:Every APD" or "30:60%-74%; 50:75%-84%; 100:85%-94%; 120:95%-110%".
export function parseBulkRnrMetricParameterLine(
  line: string,
  tabId: string,
): { name: string } & RnrMetricParameterFormValues {
  const parts = line.split("|").map((p) => p.trim());
  if (parts.length < 3) {
    throw new Error("Expected: Name | Max Points | Bands | Source (optional)");
  }
  const [name, maxPointsRaw, bandsRaw, sourceNote] = parts;

  const maxPoints = Number(maxPointsRaw);
  if (!Number.isFinite(maxPoints)) {
    throw new Error(`"${maxPointsRaw}" isn't a valid number for Max Points`);
  }

  const bands = bandsRaw
    .split(";")
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => {
      const idx = b.indexOf(":");
      if (idx === -1) throw new Error(`Band "${b}" must be in "points:label" form`);
      const points = Number(b.slice(0, idx).trim());
      const label = b.slice(idx + 1).trim();
      if (!Number.isFinite(points)) throw new Error(`"${b.slice(0, idx).trim()}" isn't a valid points number`);
      if (!label) throw new Error(`Band "${b}" is missing a label`);
      return { points, label };
    });

  return rnrMetricParameterFormSchema.parse({
    tab_id: tabId,
    name,
    max_points: maxPoints,
    bands,
    source_note: sourceNote || "",
  });
}
