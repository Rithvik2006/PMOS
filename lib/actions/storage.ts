"use server";

import { isOrgManager, requireUser, UnauthorizedError } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  r2UploadUrl,
  r2DownloadUrl,
  r2DeleteObject,
  r2PublicUrl,
  R2_PUBLIC_BUCKET,
  R2_PRIVATE_BUCKET,
} from "@/lib/r2-client";
import { createClient } from "@/lib/supabase/server";
import { getEffectiveTribeLeaderIds } from "@/lib/pdp-tribes/access";
import type { CurrentUser } from "@/lib/auth/session";

// These server actions are the sole authorization boundary for file
// storage now that objects live in R2 instead of Supabase Storage (which
// enforced the same checks via Postgres RLS on storage.objects). Every
// upload/read/delete goes through one of these first.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// admin/pm_manager/lcp/vice_president, no department scoping — matches the
// RLS shape used by audit-files, application-files, and mb-photos.
function isBroadOrgManager(actor: Pick<CurrentUser, "role">) {
  return (
    actor.role === "administrator" ||
    actor.role === "pm_manager" ||
    actor.role === "lcp" ||
    actor.role === "vice_president"
  );
}

async function getTeam(teamId: string) {
  if (!UUID_RE.test(teamId)) return null;
  const admin = createAdminClient();
  const { data } = await admin
    .from("teams")
    .select("id, team_leader_id, department_id")
    .eq("id", teamId)
    .maybeSingle();
  return data;
}

// A junior_manager's CurrentUser row has team_member_id, not a team_id
// directly — resolve it through team_members.
async function jmTeamId(actor: CurrentUser) {
  if (actor.role !== "junior_manager" || !actor.team_member_id) return null;
  const admin = createAdminClient();
  const { data } = await admin
    .from("team_members")
    .select("team_id")
    .eq("id", actor.team_member_id)
    .maybeSingle();
  return data?.team_id ?? null;
}

// Whoever logged an attendance record can view the files attached to it
// (agenda image, minutes-of-meeting, screenshots) even if they've since
// moved off the team that record's path segment names — matches the old
// engagement_files_select RLS clause keyed off the attendance table
// directly rather than current team membership.
async function isAttendanceFileOwner(actor: CurrentUser, key: string) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("attendance")
    .select("id")
    .or(`agenda_image_url.eq.${key},mom_url.eq.${key},screenshot_urls.cs.{${key}}`)
    .or(`user_id.eq.${actor.id},team_member_id.eq.${actor.team_member_id ?? "00000000-0000-0000-0000-000000000000"}`)
    .limit(1)
    .maybeSingle();
  return !!data;
}

// admin/pm_manager/lcp (unconditioned) OR a Vice President whose covered
// departments include this team's department OR the Senior Manager who
// leads this team — matches engagement-files/team-photos RLS.
async function assertTeamWriteAccess(actor: CurrentUser, teamId: string) {
  if (actor.role === "administrator" || actor.role === "pm_manager" || actor.role === "lcp") return;
  const team = await getTeam(teamId);
  if (team && actor.role === "vice_president" && actor.departmentIds.includes(team.department_id)) return;
  if (team && actor.role === "senior_manager" && team.team_leader_id === actor.id) return;
  throw new UnauthorizedError();
}

// reward-photos: admin/pm_manager/lcp/vice_president (unconditioned) OR the
// Senior Manager who leads the anchor team. Org managers upload with a
// fixed "org" anchor rather than a real team id.
async function assertRewardPhotoWriteAccess(actor: CurrentUser, pathAnchor: string) {
  if (isBroadOrgManager(actor)) return;
  const team = await getTeam(pathAnchor);
  if (team && actor.role === "senior_manager" && team.team_leader_id === actor.id) return;
  throw new UnauthorizedError();
}

// audit-files/application-files question-answer uploads: the uploader
// themself, or an org manager.
function assertOwnOrOrgManager(actor: CurrentUser, userId: string) {
  if (actor.id === userId) return;
  if (isBroadOrgManager(actor)) return;
  throw new UnauthorizedError();
}

// pdp-tribe resources: an org manager, or one of the subcategory's effective
// tribe responsibles (its own overrides, falling back to the parent
// category's) — mirrors app.is_pdp_tribe_leader() in RLS.
async function assertPdpTribeWriteAccess(actor: CurrentUser, subcategoryId: string) {
  if (isBroadOrgManager(actor)) return;
  if (actor.role !== "senior_manager") throw new UnauthorizedError();
  const supabase = await createClient();
  const leaderIds = await getEffectiveTribeLeaderIds(supabase, subcategoryId);
  if (leaderIds.includes(actor.id)) return;
  throw new UnauthorizedError();
}

// ---------- engagement-files (private) ----------

export async function getEngagementUploadUrl(teamId: string, key: string, contentType: string) {
  const actor = await requireUser();
  await assertTeamWriteAccess(actor, teamId);
  const url = await r2UploadUrl(R2_PRIVATE_BUCKET, `engagement-files/${key}`, contentType);
  return { url };
}

export async function getEngagementReadUrl(key: string) {
  const actor = await requireUser();
  const teamId = key.split("/")[0];
  if (!isBroadOrgManager(actor)) {
    const team = await getTeam(teamId);
    const isTeamLeader = team?.team_leader_id === actor.id;
    const isVpOfDept = actor.role === "vice_president" && team && actor.departmentIds.includes(team.department_id);
    const isJmOnTeam = actor.role === "junior_manager" && (await jmTeamId(actor)) === teamId;
    const ownsAttendanceFile = !isTeamLeader && !isVpOfDept && !isJmOnTeam && (await isAttendanceFileOwner(actor, key));
    if (!isTeamLeader && !isVpOfDept && !isJmOnTeam && !ownsAttendanceFile) throw new UnauthorizedError();
  }
  const { url, error } = await safeDownloadUrl(R2_PRIVATE_BUCKET, `engagement-files/${key}`);
  return { url, error };
}

export async function deleteEngagementFile(key: string) {
  const actor = await requireUser();
  const teamId = key.split("/")[0];
  await assertTeamWriteAccess(actor, teamId);
  await r2DeleteObject(R2_PRIVATE_BUCKET, `engagement-files/${key}`);
}

// ---------- avatars (public) ----------

export async function getAvatarUploadUrl(userId: string, key: string, contentType: string) {
  const actor = await requireUser();
  if (actor.id !== userId) throw new UnauthorizedError();
  const fullKey = `avatars/${key}`;
  const url = await r2UploadUrl(R2_PUBLIC_BUCKET, fullKey, contentType);
  return { url, publicUrl: r2PublicUrl(fullKey) };
}

export async function deleteAvatarFile(key: string) {
  const actor = await requireUser();
  const userId = key.split("/")[0];
  if (actor.id !== userId) throw new UnauthorizedError();
  await r2DeleteObject(R2_PUBLIC_BUCKET, `avatars/${key}`);
}

// ---------- team-photos (public) ----------

export async function getTeamPhotoUploadUrl(teamId: string, key: string, contentType: string) {
  const actor = await requireUser();
  await assertTeamWriteAccess(actor, teamId);
  const fullKey = `team-photos/${key}`;
  const url = await r2UploadUrl(R2_PUBLIC_BUCKET, fullKey, contentType);
  return { url, publicUrl: r2PublicUrl(fullKey) };
}

export async function deleteTeamPhotoFile(key: string) {
  const actor = await requireUser();
  const teamId = key.split("/")[0];
  await assertTeamWriteAccess(actor, teamId);
  await r2DeleteObject(R2_PUBLIC_BUCKET, `team-photos/${key}`);
}

// ---------- reward-photos (public) ----------

export async function getRewardPhotoUploadUrl(pathAnchor: string, key: string, contentType: string) {
  const actor = await requireUser();
  await assertRewardPhotoWriteAccess(actor, pathAnchor);
  const fullKey = `reward-photos/${key}`;
  const url = await r2UploadUrl(R2_PUBLIC_BUCKET, fullKey, contentType);
  return { url, publicUrl: r2PublicUrl(fullKey) };
}

// ---------- mb-photos (public) ----------

export async function getMbPictureUploadUrl(key: string, contentType: string) {
  const actor = await requireUser();
  if (!isBroadOrgManager(actor)) throw new UnauthorizedError();
  const fullKey = `mb-photos/${key}`;
  const url = await r2UploadUrl(R2_PUBLIC_BUCKET, fullKey, contentType);
  return { url, publicUrl: r2PublicUrl(fullKey) };
}

export async function deleteMbPictureFile(key: string) {
  const actor = await requireUser();
  if (!isBroadOrgManager(actor)) throw new UnauthorizedError();
  await r2DeleteObject(R2_PUBLIC_BUCKET, `mb-photos/${key}`);
}

// ---------- newsletter thumbnails/PDFs (public — the whole feature is a
// no-login page, so both live in the public bucket like mb-photos) ----------

export async function getNewsletterThumbnailUploadUrl(key: string, contentType: string) {
  const actor = await requireUser();
  if (!isBroadOrgManager(actor)) throw new UnauthorizedError();
  const fullKey = `newsletter-thumbnails/${key}`;
  const url = await r2UploadUrl(R2_PUBLIC_BUCKET, fullKey, contentType);
  return { url, publicUrl: r2PublicUrl(fullKey) };
}

export async function deleteNewsletterThumbnailFile(key: string) {
  const actor = await requireUser();
  if (!isBroadOrgManager(actor)) throw new UnauthorizedError();
  await r2DeleteObject(R2_PUBLIC_BUCKET, `newsletter-thumbnails/${key}`);
}

export async function getNewsletterPdfUploadUrl(key: string, contentType: string) {
  const actor = await requireUser();
  if (!isBroadOrgManager(actor)) throw new UnauthorizedError();
  const fullKey = `newsletter-pdfs/${key}`;
  const url = await r2UploadUrl(R2_PUBLIC_BUCKET, fullKey, contentType);
  return { url, publicUrl: r2PublicUrl(fullKey) };
}

export async function deleteNewsletterPdfFile(key: string) {
  const actor = await requireUser();
  if (!isBroadOrgManager(actor)) throw new UnauthorizedError();
  await r2DeleteObject(R2_PUBLIC_BUCKET, `newsletter-pdfs/${key}`);
}

// ---------- newsletter-submissions (private — unpublished drafts, read
// back only via server-signed URLs on the submit/console pages, which
// RLS already scopes to the submitter or a newsletter manager) ----------

const NEWSLETTER_SUBMITTER_ROLES: CurrentUser["role"][] = ["vice_president", "senior_manager", "junior_manager"];

export async function getNewsletterSubmissionUploadUrl(key: string, contentType: string) {
  const actor = await requireUser();
  if (!NEWSLETTER_SUBMITTER_ROLES.includes(actor.role)) throw new UnauthorizedError();
  if (key.split("/")[0] !== actor.id) throw new UnauthorizedError();
  const url = await r2UploadUrl(R2_PRIVATE_BUCKET, `newsletter-submissions/${key}`, contentType);
  return { url };
}

// The submitter, or a newsletter manager (same set as newsletters_select RLS write access).
export async function getNewsletterSubmissionReadUrl(key: string) {
  const actor = await requireUser();
  if (key.split("/")[0] !== actor.id && !isBroadOrgManager(actor)) throw new UnauthorizedError();
  const { url, error } = await safeDownloadUrl(R2_PRIVATE_BUCKET, `newsletter-submissions/${key}`);
  return { url, error };
}

// Only for discarding a photo before the submission is saved — deleting a
// saved submission cleans up its photos server-side.
export async function deleteNewsletterSubmissionFile(key: string) {
  const actor = await requireUser();
  if (key.split("/")[0] !== actor.id) throw new UnauthorizedError();
  await r2DeleteObject(R2_PRIVATE_BUCKET, `newsletter-submissions/${key}`);
}

// ---------- audit-files (private) ----------

export async function getAuditUploadUrl(userId: string, key: string, contentType: string) {
  const actor = await requireUser();
  assertOwnOrOrgManager(actor, userId);
  const url = await r2UploadUrl(R2_PRIVATE_BUCKET, `audit-files/${key}`, contentType);
  return { url };
}

export async function getAuditResourceUploadUrl(key: string, contentType: string) {
  const actor = await requireUser();
  if (!isBroadOrgManager(actor)) throw new UnauthorizedError();
  const url = await r2UploadUrl(R2_PRIVATE_BUCKET, `audit-files/${key}`, contentType);
  return { url };
}

export async function getAuditReadUrl(key: string) {
  await requireUser();
  const { url, error } = await safeDownloadUrl(R2_PRIVATE_BUCKET, `audit-files/${key}`);
  return { url, error };
}

export async function deleteAuditFile(key: string) {
  const actor = await requireUser();
  if (!isBroadOrgManager(actor)) throw new UnauthorizedError();
  await r2DeleteObject(R2_PRIVATE_BUCKET, `audit-files/${key}`);
}

// ---------- application-files (private) ----------

export async function getApplicationUploadUrl(userId: string, key: string, contentType: string) {
  const actor = await requireUser();
  assertOwnOrOrgManager(actor, userId);
  const url = await r2UploadUrl(R2_PRIVATE_BUCKET, `application-files/${key}`, contentType);
  return { url };
}

export async function getApplicationResourceUploadUrl(key: string, contentType: string) {
  const actor = await requireUser();
  if (!isBroadOrgManager(actor)) throw new UnauthorizedError();
  const url = await r2UploadUrl(R2_PRIVATE_BUCKET, `application-files/${key}`, contentType);
  return { url };
}

export async function getApplicationReadUrl(key: string) {
  await requireUser();
  const { url, error } = await safeDownloadUrl(R2_PRIVATE_BUCKET, `application-files/${key}`);
  return { url, error };
}

export async function deleteApplicationFile(key: string) {
  const actor = await requireUser();
  if (!isBroadOrgManager(actor)) throw new UnauthorizedError();
  await r2DeleteObject(R2_PRIVATE_BUCKET, `application-files/${key}`);
}

// ---------- application header images (public — shown as the banner on
// the form, like a Google Forms header; only org managers can set one) ----------

export async function getApplicationHeaderUploadUrl(key: string, contentType: string) {
  const actor = await requireUser();
  if (!isOrgManager(actor)) throw new UnauthorizedError();
  if (!contentType.startsWith("image/")) throw new Error("Header must be an image.");
  const fullKey = `application-headers/${key}`;
  const url = await r2UploadUrl(R2_PUBLIC_BUCKET, fullKey, contentType);
  return { url, publicUrl: r2PublicUrl(fullKey) };
}

export async function deleteApplicationHeaderFile(key: string) {
  const actor = await requireUser();
  if (!isOrgManager(actor)) throw new UnauthorizedError();
  await r2DeleteObject(R2_PUBLIC_BUCKET, `application-headers/${key}`);
}

// ---------- pdp-tribe resources (private) ----------

export async function getPdpResourceUploadUrl(subcategoryId: string, key: string, contentType: string) {
  const actor = await requireUser();
  await assertPdpTribeWriteAccess(actor, subcategoryId);
  const url = await r2UploadUrl(R2_PRIVATE_BUCKET, `pdp-tribe-resources/${key}`, contentType);
  return { url };
}

export async function getPdpResourceReadUrl(key: string) {
  await requireUser();
  const { url, error } = await safeDownloadUrl(R2_PRIVATE_BUCKET, `pdp-tribe-resources/${key}`);
  return { url, error };
}

export async function deletePdpResourceFile(subcategoryId: string, key: string) {
  const actor = await requireUser();
  await assertPdpTribeWriteAccess(actor, subcategoryId);
  await r2DeleteObject(R2_PRIVATE_BUCKET, `pdp-tribe-resources/${key}`);
}

// ---------- pdp certificate templates (public — org manager only) ----------

export async function getPdpCertificateTemplateUploadUrl(key: string, contentType: string) {
  const actor = await requireUser();
  if (!isBroadOrgManager(actor)) throw new UnauthorizedError();
  const fullKey = `pdp-certificate-templates/${key}`;
  const url = await r2UploadUrl(R2_PUBLIC_BUCKET, fullKey, contentType);
  return { url, publicUrl: r2PublicUrl(fullKey) };
}

export async function deletePdpCertificateTemplateFile(key: string) {
  const actor = await requireUser();
  if (!isBroadOrgManager(actor)) throw new UnauthorizedError();
  await r2DeleteObject(R2_PUBLIC_BUCKET, `pdp-certificate-templates/${key}`);
}

async function safeDownloadUrl(bucket: string, key: string) {
  try {
    const url = await r2DownloadUrl(bucket, key);
    return { url, error: null };
  } catch (e) {
    return { url: null, error: e instanceof Error ? e.message : "Failed to load file" };
  }
}
