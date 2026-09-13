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
// than a stable public link. Returns the error message instead of swallowing
// it — a caller that only checked for a null URL had no way to tell "still
// loading" apart from "will never load" (e.g. a storage RLS policy gap).
export async function getEngagementFileUrl(
  path: string,
): Promise<{ url: string | null; error: string | null }> {
  const supabase = createClient();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error) return { url: null, error: error.message };
  return { url: data.signedUrl, error: null };
}

export async function removeEngagementFile(path: string) {
  const supabase = createClient();
  await supabase.storage.from(BUCKET).remove([path]);
}

const AVATARS_BUCKET = "avatars";
const TEAM_PHOTOS_BUCKET = "team-photos";
const REWARD_PHOTOS_BUCKET = "reward-photos";

// Avatars and team photos live in public buckets (unlike engagement-files)
// — the columns that store them (users.avatar_url, team_building.
// team_picture_url) already just held an arbitrary pasted URL with zero
// access control, so a public-bucket URL is a strict improvement, not a
// regression, and every existing display site can keep rendering the
// column value directly with no signed-URL/loading-state plumbing.
export async function uploadAvatarFile(userId: string, file: File): Promise<string> {
  const supabase = createClient();
  const ext = file.name.includes(".") ? file.name.split(".").pop() : "bin";
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(AVATARS_BUCKET).upload(path, file);
  if (error) throw new Error(error.message);
  return supabase.storage.from(AVATARS_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function uploadTeamPhotoFile(teamId: string, file: File): Promise<string> {
  const supabase = createClient();
  const ext = file.name.includes(".") ? file.name.split(".").pop() : "bin";
  const path = `${teamId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(TEAM_PHOTOS_BUCKET).upload(path, file);
  if (error) throw new Error(error.message);
  return supabase.storage.from(TEAM_PHOTOS_BUCKET).getPublicUrl(path).data.publicUrl;
}

// Event photo attached to a points award. `pathAnchor` is the awarding
// Senior Manager's own team id (storage RLS checks that against
// team_leader_id) — org managers awarding an SM bypass that check entirely,
// so any anchor works for them; "org" keeps the path readable either way.
export async function uploadRewardPhotoFile(pathAnchor: string, file: File): Promise<string> {
  const supabase = createClient();
  const ext = file.name.includes(".") ? file.name.split(".").pop() : "bin";
  const path = `${pathAnchor}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(REWARD_PHOTOS_BUCKET).upload(path, file);
  if (error) throw new Error(error.message);
  return supabase.storage.from(REWARD_PHOTOS_BUCKET).getPublicUrl(path).data.publicUrl;
}

// Best-effort cleanup of a previous public-bucket upload when replacing it —
// parses the storage path back out of the public URL. Silently no-ops for
// URLs that aren't from our own bucket (e.g. old freeform pasted links from
// before this feature existed), since there's nothing of ours to delete.
function pathFromPublicUrl(url: string, bucket: string): string | null {
  const marker = `/object/public/${bucket}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(url.slice(idx + marker.length));
}

export async function removeAvatarFile(previousUrl: string) {
  const path = pathFromPublicUrl(previousUrl, AVATARS_BUCKET);
  if (!path) return;
  const supabase = createClient();
  await supabase.storage.from(AVATARS_BUCKET).remove([path]);
}

export async function removeTeamPhotoFile(previousUrl: string) {
  const path = pathFromPublicUrl(previousUrl, TEAM_PHOTOS_BUCKET);
  if (!path) return;
  const supabase = createClient();
  await supabase.storage.from(TEAM_PHOTOS_BUCKET).remove([path]);
}

const MB_PHOTOS_BUCKET = "mb-photos";

// mb_identity is a singleton, org-wide row with no team/user owner column to
// namespace a path by, unlike avatars/team-photos — every upload just goes
// under a fixed prefix.
export async function uploadMbPictureFile(file: File): Promise<string> {
  const supabase = createClient();
  const ext = file.name.includes(".") ? file.name.split(".").pop() : "bin";
  const path = `mb/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(MB_PHOTOS_BUCKET).upload(path, file);
  if (error) throw new Error(error.message);
  return supabase.storage.from(MB_PHOTOS_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function removeMbPictureFile(previousUrl: string) {
  const path = pathFromPublicUrl(previousUrl, MB_PHOTOS_BUCKET);
  if (!path) return;
  const supabase = createClient();
  await supabase.storage.from(MB_PHOTOS_BUCKET).remove([path]);
}

const AUDIT_FILES_BUCKET = "audit-files";

// Private bucket — audit submissions and their attached evidence files are
// sensitive per-person compliance data, unlike avatars/team photos. Shared
// by cycle resources (${cycleId}/resources/...) and question-answer
// uploads (${cycleId}/${userId}/${questionId}/...).
export async function uploadAuditFile(
  cycleId: string,
  questionId: string,
  userId: string,
  file: File,
): Promise<string> {
  const supabase = createClient();
  const ext = file.name.includes(".") ? file.name.split(".").pop() : "bin";
  const path = `${cycleId}/${userId}/${questionId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(AUDIT_FILES_BUCKET).upload(path, file);
  if (error) throw new Error(error.message);
  return path;
}

export async function uploadAuditResourceFile(cycleId: string, file: File): Promise<string> {
  const supabase = createClient();
  const ext = file.name.includes(".") ? file.name.split(".").pop() : "bin";
  const path = `${cycleId}/resources/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(AUDIT_FILES_BUCKET).upload(path, file);
  if (error) throw new Error(error.message);
  return path;
}

export async function getAuditFileUrl(
  path: string,
): Promise<{ url: string | null; error: string | null }> {
  const supabase = createClient();
  const { data, error } = await supabase.storage.from(AUDIT_FILES_BUCKET).createSignedUrl(path, 3600);
  if (error) return { url: null, error: error.message };
  return { url: data.signedUrl, error: null };
}

export async function removeAuditFile(path: string) {
  const supabase = createClient();
  await supabase.storage.from(AUDIT_FILES_BUCKET).remove([path]);
}

const APPLICATION_FILES_BUCKET = "application-files";

// Private bucket for OC/CC application resources (${applicationId}/resources/...)
// and question-answer file uploads (${applicationId}/${userId}/${questionId}/...)
// — same shape as AUDIT_FILES_BUCKET above.
export async function uploadApplicationFile(
  applicationId: string,
  questionId: string,
  userId: string,
  file: File,
): Promise<string> {
  const supabase = createClient();
  const ext = file.name.includes(".") ? file.name.split(".").pop() : "bin";
  const path = `${applicationId}/${userId}/${questionId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(APPLICATION_FILES_BUCKET).upload(path, file);
  if (error) throw new Error(error.message);
  return path;
}

export async function uploadApplicationResourceFile(applicationId: string, file: File): Promise<string> {
  const supabase = createClient();
  const ext = file.name.includes(".") ? file.name.split(".").pop() : "bin";
  const path = `${applicationId}/resources/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(APPLICATION_FILES_BUCKET).upload(path, file);
  if (error) throw new Error(error.message);
  return path;
}

export async function getApplicationFileUrl(
  path: string,
): Promise<{ url: string | null; error: string | null }> {
  const supabase = createClient();
  const { data, error } = await supabase.storage.from(APPLICATION_FILES_BUCKET).createSignedUrl(path, 3600);
  if (error) return { url: null, error: error.message };
  return { url: data.signedUrl, error: null };
}

export async function removeApplicationFile(path: string) {
  const supabase = createClient();
  await supabase.storage.from(APPLICATION_FILES_BUCKET).remove([path]);
}
