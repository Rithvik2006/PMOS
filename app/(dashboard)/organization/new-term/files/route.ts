import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getCurrentUser } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { r2Client } from "@/lib/r2-client";
import { isFileSource, listStoredFiles, r2BucketFor } from "@/lib/new-term";

export const maxDuration = 300;

// Without ?source: the list of every stored file. With ?source&key: that
// one file, passed through so the browser can save it. Administrators only.
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "administrator") return new Response("Not found", { status: 404 });

  const params = new URL(request.url).searchParams;
  const source = params.get("source");
  const key = params.get("key");
  if (!source || !key) {
    return Response.json({ files: await listStoredFiles() }, { headers: { "Cache-Control": "no-store" } });
  }
  if (!isFileSource(source)) return new Response("Unknown source", { status: 400 });

  const bucket = r2BucketFor(source);
  if (bucket) {
    try {
      const object = await r2Client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      if (!object.Body) return new Response("Empty", { status: 404 });
      return new Response(object.Body.transformToWebStream(), {
        headers: {
          "Content-Type": object.ContentType ?? "application/octet-stream",
          ...(object.ContentLength !== undefined ? { "Content-Length": String(object.ContentLength) } : {}),
          "Cache-Control": "no-store",
        },
      });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  }

  const { data, error } = await createAdminClient().storage.from(source.slice("supabase/".length)).download(key);
  if (error || !data) return new Response("Not found", { status: 404 });
  return new Response(data.stream(), {
    headers: { "Content-Type": data.type || "application/octet-stream", "Cache-Control": "no-store" },
  });
}
