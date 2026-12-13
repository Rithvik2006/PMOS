import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { AuthenticatedDashboard } from "@/components/shared/authenticated-dashboard";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.must_change_password) redirect("/set-password");
  return <AuthenticatedDashboard user={user}>{children}</AuthenticatedDashboard>;
}
