import "server-only";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const accountId = process.env.R2_ACCOUNT_ID!;
const accessKeyId = process.env.R2_ACCESS_KEY_ID!;
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY!;

export const R2_PUBLIC_BUCKET = process.env.R2_PUBLIC_BUCKET!;
export const R2_PRIVATE_BUCKET = process.env.R2_PRIVATE_BUCKET!;
export const R2_PUBLIC_BASE_URL = process.env.R2_PUBLIC_BASE_URL!;

export const r2Client = new S3Client({
  region: "auto",
  endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId, secretAccessKey },
});

// Short-lived — the browser uses this to PUT the file directly to R2, so
// bytes never round-trip through the Next.js server (same reason the old
// Supabase Storage flow uploaded straight from the browser).
export async function r2UploadUrl(bucket: string, key: string, contentType: string) {
  const command = new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType });
  return getSignedUrl(r2Client, command, { expiresIn: 300 });
}

export async function r2DownloadUrl(bucket: string, key: string, expiresIn = 3600) {
  const command = new GetObjectCommand({ Bucket: bucket, Key: key });
  return getSignedUrl(r2Client, command, { expiresIn });
}

export async function r2DeleteObject(bucket: string, key: string) {
  await r2Client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

// Direct server-side put — for bytes generated on the server (e.g. a PDF
// certificate) that never need to touch the browser as a presigned upload.
export async function r2PutObject(bucket: string, key: string, body: Uint8Array, contentType: string) {
  await r2Client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }));
}

export function r2PublicUrl(key: string) {
  return `${R2_PUBLIC_BASE_URL}/${key}`;
}
