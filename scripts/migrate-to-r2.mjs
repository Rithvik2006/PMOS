import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { S3Client, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

function loadEnvLocal() {
  const raw = readFileSync(new URL("../.env.local", import.meta.url), "utf-8");
  const env = {};
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    env[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim();
  }
  return env;
}

const env = loadEnvLocal();
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
});

const PUBLIC_BUCKET = env.R2_PUBLIC_BUCKET;
const PRIVATE_BUCKET = env.R2_PRIVATE_BUCKET;
const PUBLIC_BASE_URL = env.R2_PUBLIC_BASE_URL;

// bucket_id (Supabase) -> { r2Bucket, prefix, public }
const BUCKETS = {
  "engagement-files": { r2Bucket: PRIVATE_BUCKET, prefix: "engagement-files", public: false },
  "audit-files": { r2Bucket: PRIVATE_BUCKET, prefix: "audit-files", public: false },
  "application-files": { r2Bucket: PRIVATE_BUCKET, prefix: "application-files", public: false },
  avatars: { r2Bucket: PUBLIC_BUCKET, prefix: "avatars", public: true },
  "team-photos": { r2Bucket: PUBLIC_BUCKET, prefix: "team-photos", public: true },
  "reward-photos": { r2Bucket: PUBLIC_BUCKET, prefix: "reward-photos", public: true },
  "mb-photos": { r2Bucket: PUBLIC_BUCKET, prefix: "mb-photos", public: true },
};

async function listAllObjects(bucketId) {
  const objects = [];
  let page = 0;
  const pageSize = 1000;
  for (;;) {
    const { data, error } = await supabase.storage.from(bucketId).list("", {
      limit: pageSize,
      offset: page * pageSize,
    });
    // Supabase Storage's list() only lists one folder level — walk recursively.
    if (error) throw new Error(`list(${bucketId}) failed: ${error.message}`);
    if (!data || data.length === 0) break;
    for (const entry of data) {
      if (entry.id === null) {
        // it's a folder — recurse
        const nested = await listAllObjectsAt(bucketId, entry.name);
        objects.push(...nested);
      } else {
        objects.push(entry.name);
      }
    }
    if (data.length < pageSize) break;
    page++;
  }
  return objects;
}

async function listAllObjectsAt(bucketId, prefix) {
  const objects = [];
  let page = 0;
  const pageSize = 1000;
  for (;;) {
    const { data, error } = await supabase.storage.from(bucketId).list(prefix, {
      limit: pageSize,
      offset: page * pageSize,
    });
    if (error) throw new Error(`list(${bucketId}/${prefix}) failed: ${error.message}`);
    if (!data || data.length === 0) break;
    for (const entry of data) {
      const full = `${prefix}/${entry.name}`;
      if (entry.id === null) {
        objects.push(...(await listAllObjectsAt(bucketId, full)));
      } else {
        objects.push(full);
      }
    }
    if (data.length < pageSize) break;
    page++;
  }
  return objects;
}

async function alreadyInR2(r2Bucket, key) {
  try {
    await r2.send(new HeadObjectCommand({ Bucket: r2Bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
}

async function migrateBucket(bucketId, config) {
  console.log(`\n=== ${bucketId} -> r2:${config.r2Bucket}/${config.prefix}/ ===`);
  const paths = await listAllObjects(bucketId);
  console.log(`found ${paths.length} objects`);

  let copied = 0;
  let skipped = 0;
  let failed = 0;

  for (const path of paths) {
    const r2Key = `${config.prefix}/${path}`;
    if (await alreadyInR2(config.r2Bucket, r2Key)) {
      skipped++;
      continue;
    }
    const { data, error } = await supabase.storage.from(bucketId).download(path);
    if (error || !data) {
      console.error(`  FAILED to download ${bucketId}/${path}: ${error?.message}`);
      failed++;
      continue;
    }
    const buffer = Buffer.from(await data.arrayBuffer());
    const contentType = data.type || "application/octet-stream";
    try {
      await r2.send(
        new PutObjectCommand({
          Bucket: config.r2Bucket,
          Key: r2Key,
          Body: buffer,
          ContentType: contentType,
        }),
      );
      copied++;
      if (copied % 25 === 0) console.log(`  ...${copied} copied`);
    } catch (e) {
      console.error(`  FAILED to upload ${r2Key}: ${e.message}`);
      failed++;
    }
  }

  console.log(`${bucketId}: copied=${copied} skipped(existing)=${skipped} failed=${failed} total=${paths.length}`);
  return { copied, skipped, failed, total: paths.length };
}

function r2PublicUrl(prefix, path) {
  return `${PUBLIC_BASE_URL}/${prefix}/${path}`;
}

async function updatePublicUrlColumns() {
  console.log("\n=== updating DB public-URL columns to point at R2 ===");

  // users.avatar_url
  {
    const { data: rows } = await supabase.from("users").select("id, avatar_url").not("avatar_url", "is", null);
    for (const row of rows ?? []) {
      const path = supabasePublicUrlToPath(row.avatar_url, "avatars");
      if (!path) continue;
      const newUrl = r2PublicUrl("avatars", path);
      const { error } = await supabase.from("users").update({ avatar_url: newUrl }).eq("id", row.id);
      if (error) console.error(`  users ${row.id}: ${error.message}`);
      else console.log(`  users.avatar_url -> ${newUrl}`);
    }
  }

  // team_building.team_picture_url
  {
    const { data: rows } = await supabase
      .from("team_building")
      .select("id, team_picture_url")
      .not("team_picture_url", "is", null);
    for (const row of rows ?? []) {
      const path = supabasePublicUrlToPath(row.team_picture_url, "team-photos");
      if (!path) continue;
      const newUrl = r2PublicUrl("team-photos", path);
      const { error } = await supabase.from("team_building").update({ team_picture_url: newUrl }).eq("id", row.id);
      if (error) console.error(`  team_building ${row.id}: ${error.message}`);
      else console.log(`  team_building.team_picture_url -> ${newUrl}`);
    }
  }

  // reward_entries.photo_url
  {
    const { data: rows } = await supabase
      .from("reward_entries")
      .select("id, photo_url")
      .not("photo_url", "is", null);
    for (const row of rows ?? []) {
      const path = supabasePublicUrlToPath(row.photo_url, "reward-photos");
      if (!path) continue;
      const newUrl = r2PublicUrl("reward-photos", path);
      const { error } = await supabase.from("reward_entries").update({ photo_url: newUrl }).eq("id", row.id);
      if (error) console.error(`  reward_entries ${row.id}: ${error.message}`);
      else console.log(`  reward_entries.photo_url -> ${newUrl}`);
    }
  }

  // mb_identity.mb_picture_url
  {
    const { data: rows } = await supabase
      .from("mb_identity")
      .select("id, mb_picture_url")
      .not("mb_picture_url", "is", null);
    for (const row of rows ?? []) {
      const path = supabasePublicUrlToPath(row.mb_picture_url, "mb-photos");
      if (!path) continue;
      const newUrl = r2PublicUrl("mb-photos", path);
      const { error } = await supabase.from("mb_identity").update({ mb_picture_url: newUrl }).eq("id", row.id);
      if (error) console.error(`  mb_identity ${row.id}: ${error.message}`);
      else console.log(`  mb_identity.mb_picture_url -> ${newUrl}`);
    }
  }
}

function supabasePublicUrlToPath(url, bucket) {
  if (!url) return null;
  const marker = `/object/public/${bucket}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(url.slice(idx + marker.length));
}

async function main() {
  const results = {};
  for (const [bucketId, config] of Object.entries(BUCKETS)) {
    results[bucketId] = await migrateBucket(bucketId, config);
  }

  const publicBucketsFailed = Object.entries(BUCKETS)
    .filter(([, config]) => config.public)
    .some(([bucketId]) => results[bucketId].failed > 0);

  if (publicBucketsFailed) {
    console.error("\nAborting DB URL updates: at least one public-bucket file failed to copy to R2.");
  } else {
    await updatePublicUrlColumns();
  }

  console.log("\n=== summary ===");
  for (const [bucketId, r] of Object.entries(results)) {
    console.log(`${bucketId}: ${JSON.stringify(r)}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
