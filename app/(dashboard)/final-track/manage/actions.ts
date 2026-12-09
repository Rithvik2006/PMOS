"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { canManageFinalTrack } from "@/lib/final-track/access";
import { groups } from "@/lib/final-track/model";
import { listFinalTrackParticipants } from "@/lib/final-track/participants";
import { updateFinalTrack } from "@/lib/final-track/store";

type Result = { message: string; ok: boolean };
class CampaignError extends Error {}

const metricInput = z.object({
  metricId: z.string().max(80),
  group: z.enum(groups.map((group) => group.id)),
  name: z.string().trim().min(1).max(140),
  points: z.coerce.number().int().min(1).max(10000),
});
const awardInput = z.object({
  participant: z.string().min(1).max(80),
  metric: z.string().min(1).max(80),
  quantity: z.coerce.number().int().min(1).max(100),
});

function refreshCampaign() {
  revalidatePath("/final-track");
  revalidatePath("/final-track/manage");
}

export async function saveTrackMetric(_previous: Result, form: FormData): Promise<Result> {
  if (!canManageFinalTrack(await getCurrentUser())) return { ok: false, message: "You don’t have access to manage this campaign." };
  const parsed = metricInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Enter a category, activity and a whole point value from 1 to 10,000." };
  const { metricId, group, name, points } = parsed.data;
  const id = metricId || crypto.randomUUID();
  try {
    await updateFinalTrack((campaign) => {
      if (metricId && !campaign.metrics.some((metric) => metric.id === id)) {
        throw new CampaignError("This metric was not found. Reload the page and try again.");
      }
      if (campaign.metrics.some((metric) => metric.group === group && metric.id !== id && metric.name.toLowerCase() === name.toLowerCase())) {
        throw new CampaignError("An activity with that name already exists in this category.");
      }
      const metric = { id, group, name, points };
      return {
        ...campaign,
        metrics: metricId ? campaign.metrics.map((item) => item.id === id ? metric : item) : [...campaign.metrics, metric],
      };
    });
  } catch (error) {
    return { ok: false, message: error instanceof CampaignError ? error.message : "Couldn’t save the metric. Try again." };
  }
  refreshCampaign();
  return { ok: true, message: metricId ? "Metric updated." : "Metric added." };
}

export async function awardTrackPoints(_previous: Result, form: FormData): Promise<Result> {
  const actor = await getCurrentUser();
  if (!actor || !canManageFinalTrack(actor)) return { ok: false, message: "You don’t have access to manage this campaign." };
  const parsed = awardInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Choose a member and activity, and enter a quantity from 1 to 100." };
  const { participant: recipientId, metric: metricId, quantity } = parsed.data;
  const id = crypto.randomUUID();
  let total = 0;
  try {
    const participant = (await listFinalTrackParticipants()).find((item) => item.id === recipientId);
    if (!participant) throw new CampaignError("That member is no longer available. Reload the page and select a member.");
    await updateFinalTrack((campaign) => {
      if (campaign.awards.some((award) => award.id === id)) return campaign;
      const metric = campaign.metrics.find((item) => item.id === metricId);
      if (!metric) throw new CampaignError("That activity is no longer available. Reload the page and select a metric.");
      total = metric.points * quantity;
      return {
        ...campaign,
        awards: [{
          id, participant, metricName: metric.name, quantity, points: total,
          awardedAt: new Date().toISOString(), awardedBy: actor.id,
        }, ...campaign.awards],
      };
    });
  } catch (error) {
    return { ok: false, message: error instanceof CampaignError ? error.message : "Couldn’t award the points. Check the history before retrying." };
  }
  refreshCampaign();
  return { ok: true, message: `${total.toLocaleString("en-IN")} points added to the public leaderboard.` };
}

export async function revokeTrackPoints(_previous: Result, form: FormData): Promise<Result> {
  const actor = await getCurrentUser();
  if (!actor || !canManageFinalTrack(actor)) return { ok: false, message: "You don’t have access to manage this campaign." };
  const parsed = z.uuid().safeParse(form.get("awardId"));
  if (!parsed.success) return { ok: false, message: "Choose a valid award." };

  const revoked = { at: new Date().toISOString(), by: actor.id };
  try {
    await updateFinalTrack((campaign) => {
      const award = campaign.awards.find((entry) => entry.id === parsed.data);
      if (!award) throw new CampaignError("This award was not found.");
      if (award.revoked) return campaign;
      return {
        ...campaign,
        awards: campaign.awards.map((entry) => entry.id === award.id ? { ...entry, revoked } : entry),
      };
    });
  } catch (error) {
    return { ok: false, message: error instanceof CampaignError ? error.message : "Couldn’t revoke the award. Try again." };
  }
  refreshCampaign();
  return { ok: true, message: "Award revoked." };
}
