"use client";

import {
  getEngagementUploadUrl,
  getEngagementReadUrl,
  deleteEngagementFile as deleteEngagementFileAction,
  getAvatarUploadUrl,
  deleteAvatarFile as deleteAvatarFileAction,
  getTeamPhotoUploadUrl,
  deleteTeamPhotoFile as deleteTeamPhotoFileAction,
  getRewardPhotoUploadUrl,
  getMbPictureUploadUrl,
  deleteMbPictureFile as deleteMbPictureFileAction,
  getNewsletterThumbnailUploadUrl,
  deleteNewsletterThumbnailFile as deleteNewsletterThumbnailFileAction,
  getNewsletterPdfUploadUrl,
  deleteNewsletterPdfFile as deleteNewsletterPdfFileAction,
  getAuditUploadUrl,
  getAuditResourceUploadUrl,
  getAuditReadUrl,
  deleteAuditFile as deleteAuditFileAction,
  getApplicationUploadUrl,
  getApplicationResourceUploadUrl,
  getApplicationReadUrl,
  deleteApplicationFile as deleteApplicationFileAction,
  getPdpResourceUploadUrl,
  getPdpResourceReadUrl,
  deletePdpResourceFile as deletePdpResourceFileAction,
  getPdpCertificateTemplateUploadUrl,
  deletePdpCertificateTemplateFile as deletePdpCertificateTemplateFileAction,
} from "@/lib/actions/storage";

function extOf(file: File) {
  return file.name.includes(".") ? file.name.split(".").pop() : "bin";
}

async function putDirect(url: string, file: File) {
  const res = await fetch(url, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
  if (!res.ok) throw new Error(`Upload failed (${res.status})`);
}

// R2 keys are stored/returned exactly like the old Supabase Storage paths
// (no bucket prefix) — the server action adds the feature-specific prefix
// internally, so every call site and DB column keeps working unchanged.

export async function uploadEngagementFile(teamId: string, file: File): Promise<string> {
  const key = `${teamId}/${crypto.randomUUID()}.${extOf(file)}`;
  const { url } = await getEngagementUploadUrl(teamId, key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return key;
}

export async function getEngagementFileUrl(
  path: string,
): Promise<{ url: string | null; error: string | null }> {
  return getEngagementReadUrl(path);
}

export async function removeEngagementFile(path: string) {
  await deleteEngagementFileAction(path);
}

export async function uploadAvatarFile(userId: string, file: File): Promise<string> {
  const key = `${userId}/${crypto.randomUUID()}.${extOf(file)}`;
  const { url, publicUrl } = await getAvatarUploadUrl(userId, key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return publicUrl;
}

export async function uploadTeamPhotoFile(teamId: string, file: File): Promise<string> {
  const key = `${teamId}/${crypto.randomUUID()}.${extOf(file)}`;
  const { url, publicUrl } = await getTeamPhotoUploadUrl(teamId, key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return publicUrl;
}

export async function uploadRewardPhotoFile(pathAnchor: string, file: File): Promise<string> {
  const key = `${pathAnchor}/${crypto.randomUUID()}.${extOf(file)}`;
  const { url, publicUrl } = await getRewardPhotoUploadUrl(pathAnchor, key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return publicUrl;
}

// Best-effort cleanup of a previous public-bucket upload when replacing it —
// parses the storage key back out of the public R2 URL. Silently no-ops for
// URLs that aren't from our own bucket (e.g. old freeform pasted links from
// before this feature existed), since there's nothing of ours to delete.
function keyFromPublicUrl(url: string, prefix: string): string | null {
  const marker = `/${prefix}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(url.slice(idx + marker.length));
}

export async function removeAvatarFile(previousUrl: string) {
  const key = keyFromPublicUrl(previousUrl, "avatars");
  if (!key) return;
  await deleteAvatarFileAction(key);
}

export async function removeTeamPhotoFile(previousUrl: string) {
  const key = keyFromPublicUrl(previousUrl, "team-photos");
  if (!key) return;
  await deleteTeamPhotoFileAction(key);
}

export async function uploadMbPictureFile(file: File): Promise<string> {
  const key = `mb/${crypto.randomUUID()}.${extOf(file)}`;
  const { url, publicUrl } = await getMbPictureUploadUrl(key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return publicUrl;
}

export async function removeMbPictureFile(previousUrl: string) {
  const key = keyFromPublicUrl(previousUrl, "mb-photos");
  if (!key) return;
  await deleteMbPictureFileAction(key);
}

export async function uploadNewsletterThumbnailFile(file: File): Promise<string> {
  const key = `${crypto.randomUUID()}.${extOf(file)}`;
  const { url, publicUrl } = await getNewsletterThumbnailUploadUrl(key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return publicUrl;
}

export async function removeNewsletterThumbnailFile(previousUrl: string) {
  const key = keyFromPublicUrl(previousUrl, "newsletter-thumbnails");
  if (!key) return;
  await deleteNewsletterThumbnailFileAction(key);
}

export async function uploadNewsletterPdfFile(file: File): Promise<string> {
  const key = `${crypto.randomUUID()}.${extOf(file)}`;
  const { url, publicUrl } = await getNewsletterPdfUploadUrl(key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return publicUrl;
}

export async function removeNewsletterPdfFile(previousUrl: string) {
  const key = keyFromPublicUrl(previousUrl, "newsletter-pdfs");
  if (!key) return;
  await deleteNewsletterPdfFileAction(key);
}

export async function uploadAuditFile(
  cycleId: string,
  questionId: string,
  userId: string,
  file: File,
): Promise<string> {
  const key = `${cycleId}/${userId}/${questionId}/${crypto.randomUUID()}.${extOf(file)}`;
  const { url } = await getAuditUploadUrl(userId, key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return key;
}

export async function uploadAuditResourceFile(cycleId: string, file: File): Promise<string> {
  const key = `${cycleId}/resources/${crypto.randomUUID()}.${extOf(file)}`;
  const { url } = await getAuditResourceUploadUrl(key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return key;
}

export async function getAuditFileUrl(
  path: string,
): Promise<{ url: string | null; error: string | null }> {
  return getAuditReadUrl(path);
}

export async function removeAuditFile(path: string) {
  await deleteAuditFileAction(path);
}

export async function uploadApplicationFile(
  applicationId: string,
  questionId: string,
  userId: string,
  file: File,
): Promise<string> {
  const key = `${applicationId}/${userId}/${questionId}/${crypto.randomUUID()}.${extOf(file)}`;
  const { url } = await getApplicationUploadUrl(userId, key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return key;
}

export async function uploadApplicationResourceFile(applicationId: string, file: File): Promise<string> {
  const key = `${applicationId}/resources/${crypto.randomUUID()}.${extOf(file)}`;
  const { url } = await getApplicationResourceUploadUrl(key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return key;
}

export async function getApplicationFileUrl(
  path: string,
): Promise<{ url: string | null; error: string | null }> {
  return getApplicationReadUrl(path);
}

export async function removeApplicationFile(path: string) {
  await deleteApplicationFileAction(path);
}

export async function uploadPdpResourceFile(subcategoryId: string, file: File): Promise<string> {
  const key = `${subcategoryId}/${crypto.randomUUID()}.${extOf(file)}`;
  const { url } = await getPdpResourceUploadUrl(subcategoryId, key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return key;
}

export async function getPdpResourceFileUrl(
  path: string,
): Promise<{ url: string | null; error: string | null }> {
  return getPdpResourceReadUrl(path);
}

export async function removePdpResourceFile(subcategoryId: string, path: string) {
  await deletePdpResourceFileAction(subcategoryId, path);
}

export async function uploadPdpCertificateTemplateFile(file: File): Promise<string> {
  const key = `${crypto.randomUUID()}.${extOf(file)}`;
  const { url, publicUrl } = await getPdpCertificateTemplateUploadUrl(key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return publicUrl;
}

export async function removePdpCertificateTemplateFile(previousUrl: string) {
  const marker = "/pdp-certificate-templates/";
  const idx = previousUrl.indexOf(marker);
  if (idx === -1) return;
  const key = decodeURIComponent(previousUrl.slice(idx + marker.length));
  await deletePdpCertificateTemplateFileAction(key);
}
