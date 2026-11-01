import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { istToday } from "@/lib/games/ist";

// Birthdays come from the birth date on a profile — the person's own entry,
// or one imported from the LC HR sheet (which may sit under their
// team-member record if it was imported before they had a login). A
// 29 February birthday is celebrated on 28 February in other years.

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

function celebratedToday(birthDate: string, today = istToday()): boolean {
  const [year, month, day] = today.split("-");
  const birthMonthDay = birthDate.slice(5, 10);
  const celebratedOn = birthMonthDay === "02-29" && !isLeap(Number(year)) ? "02-28" : birthMonthDay;
  return celebratedOn === `${month}-${day}`;
}

// Whether today (India time) is this person's birthday. Reads only their
// own birth date.
export const isBirthdayToday = cache(
  async (user: { id: string; team_member_id: string | null }): Promise<{ year: string } | null> => {
    const admin = createAdminClient();
    const owner = user.team_member_id ? `user_id.eq.${user.id},team_member_id.eq.${user.team_member_id}` : `user_id.eq.${user.id}`;
    const { data } = await admin.from("personal_details").select("user_id, birth_date").or(owner).not("birth_date", "is", null);
    const birthDate = (data ?? []).find((d) => d.user_id === user.id)?.birth_date ?? data?.[0]?.birth_date;
    if (!birthDate) return null;
    const today = istToday();
    return celebratedToday(birthDate, today) ? { year: today.slice(0, 4) } : null;
  },
);

export type BirthdayPerson = { key: string; name: string; avatarUrl: string | null; detail: string };

const ROLE_LABEL: Record<string, string> = {
  junior_manager: "Junior Manager",
  senior_manager: "Senior Manager",
  pm_manager: "PM Manager",
  vice_president: "VP",
  lcp: "LCP",
  administrator: "Admin",
};

// Everyone (active) whose birthday is today, for the dashboard. Only names,
// photos, role and department leave this function — never the birth date.
export const getBirthdaysToday = cache(async (): Promise<BirthdayPerson[]> => {
  const admin = createAdminClient();
  const { data: details } = await admin.from("personal_details").select("user_id, team_member_id, birth_date").not("birth_date", "is", null);
  const today = istToday();
  const hits = (details ?? []).filter((d) => d.birth_date && celebratedToday(d.birth_date, today));
  if (hits.length === 0) return [];

  const userIds = hits.map((h) => h.user_id).filter((id): id is string => !!id);
  const memberIds = hits.map((h) => h.team_member_id).filter((id): id is string => !!id);
  const [{ data: users }, { data: members }] = await Promise.all([
    userIds.length > 0
      ? admin
          .from("users")
          .select("id, full_name, avatar_url, role, team_member_id, department:departments!users_department_id_fkey(name)")
          .in("id", userIds)
          .eq("is_active", true)
      : Promise.resolve({ data: [] }),
    memberIds.length > 0
      ? admin
          .from("team_members")
          .select("id, full_name, team:teams(department:departments!teams_department_id_fkey(name))")
          .in("id", memberIds)
          .eq("is_active", true)
      : Promise.resolve({ data: [] }),
  ]);

  const people = new Map<string, BirthdayPerson>();
  for (const u of (users ?? []) as unknown as {
    id: string;
    full_name: string;
    avatar_url: string | null;
    role: string;
    team_member_id: string | null;
    department: { name: string } | null;
  }[]) {
    // A JM with a login is one person whichever record holds the date.
    const key = u.team_member_id ? `tm:${u.team_member_id}` : `u:${u.id}`;
    people.set(key, {
      key,
      name: u.full_name,
      avatarUrl: u.avatar_url,
      detail: [ROLE_LABEL[u.role] ?? u.role, u.department?.name].filter(Boolean).join(" · "),
    });
  }
  for (const m of (members ?? []) as unknown as { id: string; full_name: string; team: { department: { name: string } | null } | null }[]) {
    const key = `tm:${m.id}`;
    if (people.has(key)) continue;
    people.set(key, {
      key,
      name: m.full_name,
      avatarUrl: null,
      detail: ["Junior Manager", m.team?.department?.name].filter(Boolean).join(" · "),
    });
  }
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name));
});
