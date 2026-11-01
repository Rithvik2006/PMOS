import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABEL } from "@/lib/nav-config";
import { getVisibleNavItems } from "@/lib/visible-nav";
import { DashboardShell } from "@/components/shared/dashboard-shell";
import { UserMenu } from "@/components/shared/user-menu";
import { NotificationBell } from "@/components/shared/notification-bell";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { BirthdayWish } from "@/components/shared/birthday-wish";
import { isBirthdayToday } from "@/lib/birthday";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.must_change_password) redirect("/set-password");

  const navSections = await getVisibleNavItems(user);

  const supabase = await createClient();
  const [{ data: notifications }, birthday] = await Promise.all([
    supabase
      .from("notifications")
      .select("*")
      .eq("recipient_user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20),
    isBirthdayToday(user),
  ]);

  return (
    <DashboardShell
      navSections={navSections}
      departmentLabel={user.department?.name ?? "Org-wide"}
      headerRight={
        <>
          <ThemeToggle />
          <NotificationBell notifications={notifications ?? []} />
          <UserMenu fullName={user.full_name} roleLabel={ROLE_LABEL[user.role]} avatarUrl={user.avatar_url} />
        </>
      }
    >
      {birthday && <BirthdayWish name={user.full_name} avatarUrl={user.avatar_url} year={birthday.year} />}
      {children}
    </DashboardShell>
  );
}
