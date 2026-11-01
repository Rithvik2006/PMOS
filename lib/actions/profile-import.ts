"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOrgManager } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/activity-log";
import type { Json, Tables } from "@/lib/types/database.types";
import {
  CORE_FIELDS,
  emailKey,
  isResigned,
  nameKey,
  phoneKey,
  type CoreField,
  type MappedRow,
} from "@/lib/profile-import/fields";

// Importing profile details from the LC HR sheet (org managers only).
//
//   previewProfileImport  matches each sheet row to a person in TEA and says
//                         what would happen — nothing is written.
//   applyProfileImport    writes the rows the org manager confirmed, after
//                         re-checking everything on the server.
//
// Only people who haven't filled in their own profile are updated: anyone
// with details they (or anyone but a previous import) entered is skipped.

const ROLE_LABEL: Record<string, string> = {
  junior_manager: "Junior Manager",
  senior_manager: "Senior Manager",
  pm_manager: "PM Manager",
  vice_president: "Vice President",
  lcp: "LCP",
};

type Person = {
  key: string; // "tm:<team_member_id>" for JMs, "u:<user_id>" for everyone else
  name: string;
  roleLabel: string;
  teamMemberId: string | null;
  userId: string | null; // a JM's login, or the user themself
  emails: string[];
  phone: string | null;
  contactEmail: string | null; // the email TEA shows (team_members.email for JMs)
  active: boolean;
  hasLogin: boolean;
};

// For picking a person by hand: everyone in TEA, including Junior Managers
// without a login and people who have left.
export type PersonOption = { key: string; name: string; roleLabel: string; active: boolean; hasLogin: boolean };
// "Junior Manager · no login · left"
const describe = (p: Person) =>
  [p.roleLabel, p.hasLogin ? null : "no login", p.active ? null : "left"].filter(Boolean).join(" · ");

const toOption = (p: Person): PersonOption => ({
  key: p.key,
  name: p.name,
  roleLabel: p.roleLabel,
  active: p.active,
  hasLogin: p.hasLogin,
});

export type PreviewRow = {
  rowNumber: number;
  name: string;
  role: string;
  status: string;
  resigned: boolean;
  match: { key: string; name: string; roleLabel: string; how: "email" | "phone" | "name" | "chosen" } | null;
  ambiguous: PersonOption[]; // several people fit — pick one
  alreadyFilled: boolean;
  duplicateOf: number | null; // an earlier row already matched this person
  conflicts: { field: "email" | "phone"; current: string; incoming: string }[];
  willFill: string[]; // human labels of what this row would set
};

const IMPORT_MARK = "lc_hr_import";

// Rows come from the browser, so check their shape before using them.
const textRecord = z.record(z.string().max(200), z.string().max(5000));
const mappedRowSchema = z.object({
  rowNumber: z.number().int(),
  name: z.string().max(200),
  emails: z.array(z.string().max(200)).max(10),
  mainEmail: z.string().max(200),
  phone: z.string().max(40),
  status: z.string().max(100),
  role: z.string().max(100),
  core: z.partialRecord(z.enum(Object.keys(CORE_FIELDS) as [CoreField, ...CoreField[]]), z.string().max(1000)),
  extra: textRecord,
  sensitive: textRecord,
});
const parseRows = (rows: unknown) => z.array(mappedRowSchema).max(2000).parse(rows) as MappedRow[];

type MatchHow = "email" | "phone" | "name";

function hasCoreValue(d: Tables<"personal_details">): boolean {
  return (Object.keys(CORE_FIELDS) as CoreField[]).some((f) => {
    const v = d[f];
    return v !== null && v !== undefined && String(v).trim() !== "";
  });
}

// Filled "by the person" = has any detail, and wasn't last written by an
// import (an import stamps extra.lc_hr_import.at; any later edit moves
// updated_at past it).
function filledByPerson(d: Tables<"personal_details"> | undefined): boolean {
  if (!d || !hasCoreValue(d)) return false;
  const mark = (d.extra as Record<string, unknown> | null)?.[IMPORT_MARK] as { at?: string } | undefined;
  if (!mark?.at) return true;
  return Math.abs(Date.parse(d.updated_at) - Date.parse(mark.at)) > 60_000;
}

async function loadPeople() {
  const admin = createAdminClient();
  const [{ data: members }, { data: users }, { data: details }] = await Promise.all([
    // Everyone — active or not — so people who've left can still be matched.
    admin.from("team_members").select("id, full_name, email, phone, is_active"),
    admin
      .from("users")
      .select("id, full_name, email, phone, role, team_member_id, is_active")
      .in("role", ["junior_manager", "senior_manager", "pm_manager", "vice_president", "lcp"]),
    admin.from("personal_details").select("*"),
  ]);
  const loginByMember = new Map((users ?? []).filter((u) => u.team_member_id).map((u) => [u.team_member_id!, u]));
  const people: Person[] = [
    ...(members ?? []).map((m) => {
      const login = loginByMember.get(m.id);
      return {
        key: `tm:${m.id}`,
        name: m.full_name,
        roleLabel: "Junior Manager",
        teamMemberId: m.id,
        userId: login?.id ?? null,
        emails: [m.email, login?.email].map(emailKey).filter(Boolean),
        phone: m.phone ?? login?.phone ?? null,
        contactEmail: m.email,
        active: m.is_active,
        hasLogin: !!login,
      };
    }),
    ...(users ?? [])
      .filter((u) => u.role !== "junior_manager")
      .map((u) => ({
        key: `u:${u.id}`,
        name: u.full_name,
        roleLabel: ROLE_LABEL[u.role] ?? u.role,
        teamMemberId: null,
        userId: u.id,
        emails: [emailKey(u.email)].filter(Boolean),
        phone: u.phone,
        contactEmail: u.email,
        active: u.is_active,
        hasLogin: true,
      })),
  ];
  const detailsFor = (p: Person) =>
    (details ?? []).filter((d) => (p.userId && d.user_id === p.userId) || (p.teamMemberId && d.team_member_id === p.teamMemberId));
  return { people, detailsFor };
}

function matchRow(row: MappedRow, everyone: Person[]): { person: Person | null; how: MatchHow; ambiguous: Person[] } {
  const active = everyone.filter((p) => p.active);
  const found = matchAmong(row, active);
  if (found.person || found.ambiguous.length > 0) return found;
  return matchAmong(row, everyone.filter((p) => !p.active));
}

function matchAmong(row: MappedRow, people: Person[]): { person: Person | null; how: MatchHow; ambiguous: Person[] } {
  const byEmail = people.filter((p) => row.emails.some((e) => p.emails.includes(e)));
  if (byEmail.length === 1) return { person: byEmail[0], how: "email", ambiguous: [] };
  const pk = phoneKey(row.phone);
  const byPhone = pk.length === 10 ? people.filter((p) => phoneKey(p.phone) === pk) : [];
  if (byEmail.length === 0 && byPhone.length === 1) return { person: byPhone[0], how: "phone", ambiguous: [] };
  const nk = nameKey(row.name);
  const byName = nk ? people.filter((p) => nameKey(p.name) === nk) : [];
  if (byEmail.length === 0 && byPhone.length === 0 && byName.length === 1) return { person: byName[0], how: "name", ambiguous: [] };
  const ambiguous = [...new Set([...byEmail, ...byPhone, ...byName])];
  return { person: null, how: "email", ambiguous };
}

function plan(row: MappedRow, person: Person) {
  const conflicts: PreviewRow["conflicts"] = [];
  const willFill: string[] = [];
  // A person's login email is never changed; only a JM's contact email.
  if (row.mainEmail && person.teamMemberId) {
    if (!person.contactEmail) willFill.push("Email");
    else if (emailKey(person.contactEmail) !== emailKey(row.mainEmail))
      conflicts.push({ field: "email", current: person.contactEmail, incoming: row.mainEmail });
  }
  if (row.phone) {
    if (!person.phone) willFill.push("Phone");
    else if (phoneKey(person.phone) !== phoneKey(row.phone)) conflicts.push({ field: "phone", current: person.phone, incoming: row.phone });
  }
  for (const f of Object.keys(row.core) as CoreField[]) willFill.push(CORE_FIELDS[f]);
  if (Object.keys(row.extra).length) willFill.push(`${Object.keys(row.extra).length} more details`);
  if (Object.keys(row.sensitive).length) willFill.push(`${Object.keys(row.sensitive).length} private details`);
  return { conflicts, willFill };
}

export async function previewProfileImport(input: unknown): Promise<{ rows: PreviewRow[]; people: PersonOption[] }> {
  await requireOrgManager();
  const rows = parseRows(input);
  const { people, detailsFor } = await loadPeople();
  const matchedBy = new Map<string, number>();

  const preview = rows
    .filter((r) => r.name || r.emails.length)
    .map((row): PreviewRow => {
      const { person, how, ambiguous } = matchRow(row, people);
      const base = {
        rowNumber: row.rowNumber,
        name: row.name,
        role: row.role,
        status: row.status,
        resigned: isResigned(row.status),
        ambiguous: ambiguous.map(toOption),
      };
      if (!person) return { ...base, match: null, alreadyFilled: false, duplicateOf: null, conflicts: [], willFill: [] };
      const duplicateOf = matchedBy.get(person.key) ?? null;
      if (duplicateOf === null) matchedBy.set(person.key, row.rowNumber);
      const { conflicts, willFill } = plan(row, person);
      return {
        ...base,
        match: { key: person.key, name: person.name, roleLabel: describe(person), how },
        alreadyFilled: detailsFor(person).some(filledByPerson),
        duplicateOf,
        conflicts,
        willFill,
      };
    });

  return {
    rows: preview,
    people: people.map(toOption).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

// For a row matched by hand on the review screen.
export async function previewManualMatch(input: unknown, personKey: string): Promise<PreviewRow> {
  await requireOrgManager();
  const [row] = parseRows([input]);
  const { people, detailsFor } = await loadPeople();
  const person = people.find((p) => p.key === personKey);
  if (!person) throw new Error("That person wasn't found.");
  const { conflicts, willFill } = plan(row, person);
  return {
    rowNumber: row.rowNumber,
    name: row.name,
    role: row.role,
    status: row.status,
    resigned: isResigned(row.status),
    ambiguous: [],
    match: { key: person.key, name: person.name, roleLabel: describe(person), how: "chosen" },
    alreadyFilled: detailsFor(person).some(filledByPerson),
    duplicateOf: null,
    conflicts,
    willFill,
  };
}

export type ApplyItem = { row: MappedRow; personKey: string; replaceEmail: boolean; replacePhone: boolean };

export async function applyProfileImport(
  input: unknown,
  sourceName: string,
): Promise<{ updated: number; skipped: { rowNumber: number; reason: string }[] }> {
  const actor = await requireOrgManager();
  const items = z
    .array(z.object({ row: mappedRowSchema, personKey: z.string().max(80), replaceEmail: z.boolean(), replacePhone: z.boolean() }))
    .max(2000)
    .parse(input) as ApplyItem[];
  const admin = createAdminClient();
  const { people, detailsFor } = await loadPeople();
  const peopleByKey = new Map(people.map((p) => [p.key, p]));
  const source = String(sourceName ?? "").slice(0, 200);
  const skipped: { rowNumber: number; reason: string }[] = [];
  const seen = new Set<string>();
  let updated = 0;

  for (const { row, personKey, replaceEmail, replacePhone } of items) {
    const person = peopleByKey.get(personKey);
    if (!person) {
      skipped.push({ rowNumber: row.rowNumber, reason: "Person not found" });
      continue;
    }
    if (seen.has(person.key)) {
      skipped.push({ rowNumber: row.rowNumber, reason: `${person.name} was already updated from another row` });
      continue;
    }
    seen.add(person.key);
    const existing = detailsFor(person);
    if (existing.some(filledByPerson)) {
      skipped.push({ rowNumber: row.rowNumber, reason: `${person.name} has already filled in their profile` });
      continue;
    }

    const at = new Date().toISOString();
    const owner = person.userId ? { user_id: person.userId } : { team_member_id: person.teamMemberId! };

    // Profile fields (personal_details), keyed to the login when there is one.
    const core: Partial<Record<CoreField, string>> = {};
    for (const f of Object.keys(CORE_FIELDS) as CoreField[]) {
      const v = row.core?.[f];
      if (typeof v === "string" && v.trim()) core[f] = v.trim().slice(0, 500);
    }
    const target = existing.find((d) => (person.userId ? d.user_id === person.userId : d.team_member_id === person.teamMemberId));
    const extraJson = { ...((target?.extra as Record<string, unknown>) ?? {}), [IMPORT_MARK]: { at, by: actor.id, source } };
    const pd = target
      ? await admin.from("personal_details").update({ ...core, extra: extraJson as Json }).eq("id", target.id).select("id").single()
      : await admin.from("personal_details").insert({ ...owner, ...core, extra: extraJson as Json }).select("id").single();
    if (pd.error) {
      skipped.push({ rowNumber: row.rowNumber, reason: pd.error.message });
      continue;
    }

    // More details (org managers + the person) and private details (org managers).
    const conflictKey = person.userId ? "user_id" : "team_member_id";
    const clip = (o: Record<string, string>) =>
      Object.fromEntries(Object.entries(o ?? {}).slice(0, 60).map(([k, v]) => [String(k).slice(0, 80), String(v).slice(0, 2000)]));
    if (Object.keys(row.extra ?? {}).length) {
      const { error } = await admin
        .from("profile_extra_details")
        .upsert({ ...owner, details: clip(row.extra), source, imported_at: at, imported_by: actor.id }, { onConflict: conflictKey });
      if (error) skipped.push({ rowNumber: row.rowNumber, reason: `More details: ${error.message}` });
    }
    if (Object.keys(row.sensitive ?? {}).length) {
      const { error } = await admin
        .from("profile_sensitive_details")
        .upsert({ ...owner, details: clip(row.sensitive), source, imported_at: at, imported_by: actor.id }, { onConflict: conflictKey });
      if (error) skipped.push({ rowNumber: row.rowNumber, reason: `Private details: ${error.message}` });
    }

    // Contact email/phone: fill blanks; replace only where the org manager said so.
    const { conflicts } = plan(row, person);
    const wantsEmail = row.mainEmail && person.teamMemberId && (!person.contactEmail || (replaceEmail && conflicts.some((c) => c.field === "email")));
    const wantsPhone = row.phone && (!person.phone || (replacePhone && conflicts.some((c) => c.field === "phone")));
    if (person.teamMemberId && (wantsEmail || wantsPhone)) {
      await admin
        .from("team_members")
        .update({ ...(wantsEmail ? { email: row.mainEmail.slice(0, 200) } : {}), ...(wantsPhone ? { phone: row.phone } : {}) })
        .eq("id", person.teamMemberId);
    } else if (person.userId && wantsPhone) {
      await admin.from("users").update({ phone: row.phone }).eq("id", person.userId);
    }

    await logActivity({
      actor,
      module: "profile_import",
      recordId: pd.data.id,
      action: target ? "update" : "create",
      previousValue: target ?? null,
      newValue: { person: person.name, source, fields: Object.keys(core), extra: Object.keys(row.extra ?? {}), private: Object.keys(row.sensitive ?? {}).length },
    });
    updated += 1;
  }

  revalidatePath("/organization/junior-managers");
  revalidatePath("/organization/senior-managers");
  revalidatePath("/profile");
  return { updated, skipped };
}
