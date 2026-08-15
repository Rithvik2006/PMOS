"use client";

import { createClient } from "@/lib/supabase/client";

const BUCKET = "engagement-files";

// Uploads happen directly from the browser (not through a server action) so
// large files never round-trip through the Next.js server — RLS on
// storage.objects enforces the same team-scoping as everywhere else, keyed
// off the team_id path segment.
export async function uploadEngagementFile(teamId: string, file: File): Promise<string> {
  const supabase = createClient();
  const ext = file.name.includes(".") ? file.name.split(".").pop() : "bin";
  const path = `${teamId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file);
  if (error) throw new Error(error.message);
  return path;
}

// The bucket is private, so every read needs a short-lived signed URL rather
// than a stable public link.
export async function getEngagementFileUrl(path: string): Promise<string | null> {
  const supabase = createClient();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error) return null;
  return data.signedUrl;
}

export async function removeEngagementFile(path: string) {
  const supabase = createClient();
  await supabase.storage.from(BUCKET).remove([path]);
}
