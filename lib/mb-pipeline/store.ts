import "server-only";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { r2Client, R2_PRIVATE_BUCKET } from "@/lib/r2-client";
import type { Pipeline, PipelineCollection } from "./model";

const key = "mb-pipeline/current.json";

export async function loadPipeline(): Promise<{ data: PipelineCollection; etag?: string }> {
  try {
    const object = await r2Client.send(new GetObjectCommand({ Bucket: R2_PRIVATE_BUCKET, Key: key }));
    if (!object.Body || !object.ETag) throw new Error("Pipeline storage returned an incomplete response.");
    const stored = JSON.parse(await object.Body.transformToString()) as PipelineCollection | Omit<Pipeline, "id" | "title">;
    const data = "imports" in stored ? stored : {
      imports: stored.members.length ? [{ ...stored, id: "legacy", title: "Previous pipeline" }] : [],
    };
    return { data, etag: object.ETag };
  } catch (error) {
    if (error instanceof Error && ["NotFound", "NoSuchKey"].includes(error.name)) {
      return { data: { imports: [] } };
    }
    throw error;
  }
}

export async function savePipeline(data: PipelineCollection, etag?: string) {
  await r2Client.send(new PutObjectCommand({
    Bucket: R2_PRIVATE_BUCKET, Key: key, ContentType: "application/json",
    Body: Buffer.from(JSON.stringify(data)),
    ...(etag ? { IfMatch: etag } : { IfNoneMatch: "*" }),
  }));
}
