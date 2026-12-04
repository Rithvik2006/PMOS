import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";

const MAX_PHOTO_BYTES = 10_000_000;

export async function GET(request: Request) {
  const actor = await getCurrentUser();
  if (!actor || !isOrgManager(actor)) return new Response(null, { status: 403 });

  const photo = new URL(request.url).searchParams.get("url") ?? "";
  const r2 = process.env.R2_PUBLIC_BASE_URL?.replace(/\/$/, "");
  const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const prefixes = [
    ...(r2 ? [`${r2}/avatars/`] : []),
    ...(supabase ? [`${supabase}/storage/v1/object/public/avatars/`] : []),
  ];
  const prefix = prefixes.find((value) => photo.startsWith(value));
  const key = prefix ? photo.slice(prefix.length) : "";
  if (!prefix || !/^[\w-]+\/[\w.-]+\.[\w]+$/.test(key)) return new Response(null, { status: 404 });

  try {
    const response = await fetch(prefix + key, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(4500),
    });
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !/^image\/(?:jpeg|png|webp|gif|avif|bmp)(?:;|$)/i.test(type) ||
      Number(response.headers.get("content-length")) > MAX_PHOTO_BYTES) {
      await response.body?.cancel();
      return new Response(null, { status: 404 });
    }
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength > MAX_PHOTO_BYTES) return new Response(null, { status: 404 });
    return new Response(bytes, {
      headers: { "Content-Type": type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
