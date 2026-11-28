import "server-only";
import { GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand } from "@aws-sdk/client-s3";
import { createAdminClient } from "@/lib/supabase/admin";
import { r2Client, r2DeleteObject, R2_PRIVATE_BUCKET } from "@/lib/r2-client";
import type { MesDirectory, MesPerson, MesRow } from "./model";

const prefix = "mes-imports/";
export const mesId = /^\d{13}-[a-f0-9-]{36}$/;
export type MesImport = { title?: string; named: boolean; rows: MesRow[]; questionOrder?: string[] };
const keyFor = (id: string) => `${prefix}${id}.json`;

function isMissing(error: unknown) {
  return error instanceof Error && (error.name === "NoSuchKey" || error.name === "NotFound");
}

export async function mesDirectory(withPeople: boolean): Promise<MesDirectory> {
  const db = createAdminClient();
  const [departments, teams, users, members] = await Promise.all([
    db.from("departments").select("id,name").order("name"),
    db.from("teams").select("id,name,department_id,team_leader_id,team_building(team_name)").eq("is_active", true).order("name"),
    withPeople ? db.from("users").select("id,full_name,email,team_member_id,department_id,role").eq("is_active", true) : null,
    withPeople ? db.from("team_members").select("id,full_name,email,team_id").eq("is_active", true) : null,
  ]);
  if (departments.error || teams.error || users?.error || members?.error) throw new Error("Could not load the TEA directory.");
  const teamById = new Map(teams.data.map((team) => [team.id, team]));
  const leaderTeam = new Map<string, string>();
  for (const team of teams.data) {
    if (leaderTeam.has(team.team_leader_id)) leaderTeam.set(team.team_leader_id, "");
    else leaderTeam.set(team.team_leader_id, team.id);
  }
  const memberUsers = new Map(users?.data?.flatMap((user) => user.team_member_id ? [[user.team_member_id, user] as const] : []) ?? []);
  const people: MesPerson[] = (members?.data ?? []).map((member) => {
    const user = memberUsers.get(member.id);
    return {
      id: member.id, name: member.full_name, emails: [member.email, user?.email].filter((email): email is string => Boolean(email)),
      department: teamById.get(member.team_id)?.department_id ?? user?.department_id ?? null,
      team: teamById.has(member.team_id) ? member.team_id : null, role: user?.role ?? "junior_manager",
    };
  });
  for (const user of users?.data ?? []) {
    if (user.team_member_id && people.some((person) => person.id === user.team_member_id)) continue;
    people.push({ id: user.id, name: user.full_name, emails: [user.email], department: user.department_id,
      team: leaderTeam.get(user.id) || null, role: user.role });
  }
  return {
    departments: departments.data.map((department) => ({ id: department.id, label: department.name })),
    teams: teams.data.map((team) => ({
      id: team.id, label: team.team_building?.team_name || team.name || "Unnamed team", department: team.department_id,
    })),
    people: people.sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function saveMesImport(data: MesImport & { title: string }) {
  const id = `${Date.now()}-${crypto.randomUUID()}`;
  await r2Client.send(new PutObjectCommand({
    Bucket: R2_PRIVATE_BUCKET,
    Key: keyFor(id),
    Body: Buffer.from(JSON.stringify(data)),
    ContentType: "application/json",
    Metadata: { title: Buffer.from(data.title, "utf8").toString("base64") },
  }));
  return id;
}

export async function deleteMesImport(id: string, canDeleteNamed: boolean) {
  const data = await loadMesImport(id);
  if (!data) return "missing";
  if (data.named && !canDeleteNamed) return "forbidden";
  await r2DeleteObject(R2_PRIVATE_BUCKET, keyFor(id));
  return "deleted";
}

export async function mesImports() {
  // IDs sort by time. Walk the bucket pages before taking the latest imports.
  const ids: string[] = [];
  let next: string | undefined;
  do {
    const page = await r2Client.send(new ListObjectsV2Command({ Bucket: R2_PRIVATE_BUCKET, Prefix: prefix, ContinuationToken: next }));
    for (const object of page.Contents ?? []) {
      const id = object.Key?.slice(prefix.length, -5) ?? "";
      if (object.Key === keyFor(id) && mesId.test(id)) ids.push(id);
    }
    next = page.NextContinuationToken;
  } while (next);
  const sorted = ids.sort().reverse();
  const imports: { id: string; title: string | null }[] = [];
  for (let offset = 0; offset < sorted.length; offset += 10) {
    const group = await Promise.all(sorted.slice(offset, offset + 10).map(async (id) => {
      try {
        const object = await r2Client.send(new HeadObjectCommand({ Bucket: R2_PRIVATE_BUCKET, Key: keyFor(id) }));
        const title = object.Metadata?.title;
        return { id, title: title ? Buffer.from(title, "base64").toString("utf8") : null };
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    }));
    imports.push(...group.filter((item) => item !== null));
  }
  return imports;
}

export async function loadMesImport(id: string): Promise<MesImport | null> {
  if (!mesId.test(id)) return null;
  try {
    const object = await r2Client.send(new GetObjectCommand({ Bucket: R2_PRIVATE_BUCKET, Key: keyFor(id) }));
    if (!object.Body) return null;
    return JSON.parse(await object.Body.transformToString()) as MesImport;
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}
