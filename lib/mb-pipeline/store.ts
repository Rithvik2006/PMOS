import "server-only";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { r2Client, R2_PRIVATE_BUCKET } from "@/lib/r2-client";
import type { Pipeline } from "./model";

const key = "mb-pipeline/current.json";

export async function loadPipeline(): Promise<{ data: Pipeline; etag?: string }> {
  try {
    const object = await r2Client.send(new GetObjectCommand({ Bucket: R2_PRIVATE_BUCKET, Key: key }));
    if (!object.Body || !object.ETag) throw new Error("Pipeline storage returned an incomplete response.");
    return { data: JSON.parse(await object.Body.transformToString()) as Pipeline, etag: object.ETag };
  } catch (error) {
    if (error instanceof Error && ["NotFound", "NoSuchKey"].includes(error.name)) {
      return { data: { updatedAt: "", members: [] } };
    }
    throw error;
  }
}

export async function savePipeline(data: Pipeline, etag?: string) {
  await r2Client.send(new PutObjectCommand({
    Bucket: R2_PRIVATE_BUCKET, Key: key, ContentType: "application/json",
    Body: Buffer.from(JSON.stringify(data)),
    ...(etag ? { IfMatch: etag } : { IfNoneMatch: "*" }),
  }));
}
