import "server-only";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { R2_PRIVATE_BUCKET, r2Client } from "@/lib/r2-client";
import { initialMetrics, type Campaign } from "./model";

const Key = "final-track/2026.json";
const Bucket = R2_PRIVATE_BUCKET;

export async function loadFinalTrack(): Promise<{ campaign: Campaign; etag?: string }> {
  try {
    const object = await r2Client.send(new GetObjectCommand({ Bucket, Key }));
    if (!object.Body || !object.ETag) throw new Error("Incomplete Final Track data.");
    return { campaign: JSON.parse(await object.Body.transformToString()) as Campaign, etag: object.ETag };
  } catch (error) {
    if (error instanceof Error && ["NoSuchKey", "NotFound"].includes(error.name)) {
      return { campaign: { metrics: [...initialMetrics], awards: [] } };
    }
    throw error;
  }
}

export async function updateFinalTrack(change: (campaign: Campaign) => Campaign) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { campaign, etag } = await loadFinalTrack();
    const next = change(campaign);
    if (next === campaign) return;
    try {
      await r2Client.send(new PutObjectCommand({
        Bucket, Key, Body: JSON.stringify(next), ContentType: "application/json",
        ...(etag ? { IfMatch: etag } : { IfNoneMatch: "*" }),
      }));
      return;
    } catch (error) {
      const conflict = error instanceof Error && ["PreconditionFailed", "ConditionalRequestConflict"].includes(error.name);
      if (!conflict || attempt === 3) throw error;
    }
  }
}
