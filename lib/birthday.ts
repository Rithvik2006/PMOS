import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { istToday } from "@/lib/games/ist";

// Whether today (India time) is this person's birthday, from the birth date
// on their profile — their own entry, or one imported from the LC HR sheet
// (which may sit under their team-member record if it was imported before
// they had a login). A 29 February birthday is celebrated on 28 February in
// other years. Reads only this one person's birth date.
export const isBirthdayToday = cache(
  async (user: { id: string; team_member_id: string | null }): Promise<{ year: string } | null> => {
    const admin = createAdminClient();
    const owner = user.team_member_id ? `user_id.eq.${user.id},team_member_id.eq.${user.team_member_id}` : `user_id.eq.${user.id}`;
    const { data } = await admin.from("personal_details").select("user_id, birth_date").or(owner).not("birth_date", "is", null);
    const birthDate = (data ?? []).find((d) => d.user_id === user.id)?.birth_date ?? data?.[0]?.birth_date;
    if (!birthDate) return null;

    const today = istToday(); // YYYY-MM-DD
    const [year, month, day] = today.split("-");
    const birthMonthDay = birthDate.slice(5, 10);
    const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const celebratedOn = birthMonthDay === "02-29" && !isLeap(Number(year)) ? "02-28" : birthMonthDay;
    return celebratedOn === `${month}-${day}` ? { year } : null;
  },
);
