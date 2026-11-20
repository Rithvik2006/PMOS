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
  getNewsletterSubmissionUploadUrl,
  getNewsletterSubmissionReadUrl,
  deleteNewsletterSubmissionFile as deleteNewsletterSubmissionFileAction,
  getAuditUploadUrl,
  getAuditResourceUploadUrl,
  getAuditReadUrl,
  deleteAuditFile as deleteAuditFileAction,
  getApplicationUploadUrl,
  getApplicationResourceUploadUrl,
  getApplicationReadUrl,
  deleteApplicationFile as deleteApplicationFileAction,
  getApplicationHeaderUploadUrl,
  deleteApplicationHeaderFile as deleteApplicationHeaderFileAction,
  getPdpResourceUploadUrl,
  getPdpResourceReadUrl,
  deletePdpResourceFile as deletePdpResourceFileAction,
  getPdpCertificateTemplateUploadUrl,
  deletePdpCertificateTemplateFile as deletePdpCertificateTemplateFileAction,
} from "@/lib/actions/storage";
import { getPublicApplicationUploadUrl } from "@/lib/actions/application-public";

function extOf(file: File) {
  return file.name.includes(".") ? file.name.split(".").pop() : "bin";
}

// iPhones (with Settings > Camera > Formats set to "High Efficiency", the
// default) hand the browser a HEIC file even when it's named/typed as a
// .jpg — `file.name`/`file.type` both lie. Only Safari can decode HEIC in
// an <img>, so every other browser silently fails to render it, which
// looked like "the upload didn't work" (it did — the file just can't be
// displayed). Sniffed from the real bytes since name/type aren't trustworthy;
// converted client-side (no server round trip) before it ever reaches R2.
const HEIC_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "hevm", "hevs", "mif1", "msf1"]);

async function isHeic(file: File): Promise<boolean> {
  const header = await file.slice(0, 12).arrayBuffer();
  const bytes = new Uint8Array(header);
  if (bytes.length < 12) return false;
  const boxType = String.fromCharCode(...bytes.slice(4, 8));
  if (boxType !== "ftyp") return false;
  const brand = String.fromCharCode(...bytes.slice(8, 12));
  return HEIC_BRANDS.has(brand);
}

async function convertHeicToJpeg(file: File): Promise<File> {
  const heic2any = (await import("heic2any")).default;
  const result = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.9 });
  const blob = Array.isArray(result) ? result[0] : result;
  const newName = file.name.replace(/\.\w+$/, "") + ".jpg";
  return new File([blob], newName, { type: "image/jpeg" });
}

// Called at the top of every uploadXFile() below so every upload surface
// gets this for free — a no-op for the vast majority of files that aren't
// HEIC (the signature check is a few bytes, not a full read).
async function prepareFileForUpload(file: File): Promise<File> {
  try {
    if (await isHeic(file)) return await convertHeicToJpeg(file);
  } catch (e) {
    console.error("HEIC conversion failed, uploading original file:", e);
  }
  return file;
}

async function putDirect(url: string, file: File) {
  const res = await fetch(url, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
  if (!res.ok) throw new Error(`Upload failed (${res.status})`);
}

// R2 keys are stored/returned exactly like the old Supabase Storage paths
// (no bucket prefix) — the server action adds the feature-specific prefix
// internally, so every call site and DB column keeps working unchanged.

export async function uploadEngagementFile(teamId: string, file: File): Promise<string> {
  file = await prepareFileForUpload(file);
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
  file = await prepareFileForUpload(file);
  const key = `${userId}/${crypto.randomUUID()}.${extOf(file)}`;
  const { url, publicUrl } = await getAvatarUploadUrl(userId, key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return publicUrl;
}

export async function uploadTeamPhotoFile(teamId: string, file: File): Promise<string> {
  file = await prepareFileForUpload(file);
  const key = `${teamId}/${crypto.randomUUID()}.${extOf(file)}`;
  const { url, publicUrl } = await getTeamPhotoUploadUrl(teamId, key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return publicUrl;
}

export async function uploadRewardPhotoFile(pathAnchor: string, file: File): Promise<string> {
  file = await prepareFileForUpload(file);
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
  file = await prepareFileForUpload(file);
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
  file = await prepareFileForUpload(file);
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
  file = await prepareFileForUpload(file);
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

export async function uploadNewsletterSubmissionFile(userId: string, file: File): Promise<string> {
  file = await prepareFileForUpload(file);
  const key = `${userId}/${crypto.randomUUID()}.${extOf(file)}`;
  const { url } = await getNewsletterSubmissionUploadUrl(key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return key;
}

export async function getNewsletterSubmissionFileUrl(
  path: string,
): Promise<{ url: string | null; error: string | null }> {
  return getNewsletterSubmissionReadUrl(path);
}

export async function removeNewsletterSubmissionFile(path: string) {
  await deleteNewsletterSubmissionFileAction(path);
}

export async function uploadAuditFile(
  cycleId: string,
  questionId: string,
  userId: string,
  file: File,
): Promise<string> {
  file = await prepareFileForUpload(file);
  const key = `${cycleId}/${userId}/${questionId}/${crypto.randomUUID()}.${extOf(file)}`;
  const { url } = await getAuditUploadUrl(userId, key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return key;
}

export async function uploadAuditResourceFile(cycleId: string, file: File): Promise<string> {
  file = await prepareFileForUpload(file);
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
  file = await prepareFileForUpload(file);
  const key = `${applicationId}/${userId}/${questionId}/${crypto.randomUUID()}.${extOf(file)}`;
  const { url } = await getApplicationUploadUrl(userId, key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return key;
}

// A file on an Internal Roles form opened through its shared link (no
// TEA login): the link’s token stands in for the signed-in user.
export async function uploadPublicApplicationFile(token: string, questionId: string, file: File): Promise<string> {
  file = await prepareFileForUpload(file);
  const type = file.type || "application/octet-stream";
  const { url, key } = await getPublicApplicationUploadUrl(token, questionId, extOf(file) ?? "bin", type, file.size);
  const res = await fetch(url, { method: "PUT", body: file, headers: { "Content-Type": type } });
  if (!res.ok) throw new Error(`Upload failed (${res.status})`);
  return key;
}

export async function uploadApplicationResourceFile(applicationId: string, file: File): Promise<string> {
  file = await prepareFileForUpload(file);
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

export async function uploadApplicationHeaderFile(applicationId: string, file: File): Promise<string> {
  file = await prepareFileForUpload(file);
  const key = `${applicationId}/${crypto.randomUUID()}.${extOf(file)}`;
  const { url, publicUrl } = await getApplicationHeaderUploadUrl(key, file.type || "application/octet-stream");
  await putDirect(url, file);
  return publicUrl;
}

export async function removeApplicationHeaderFile(previousUrl: string) {
  const key = keyFromPublicUrl(previousUrl, "application-headers");
  if (!key) return;
  await deleteApplicationHeaderFileAction(key);
}

export async function uploadPdpResourceFile(subcategoryId: string, file: File): Promise<string> {
  file = await prepareFileForUpload(file);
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
  file = await prepareFileForUpload(file);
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
