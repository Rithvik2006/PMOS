import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { SetPasswordForm } from "./set-password-form";

export default async function SetPasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return <SetPasswordForm forced={user.must_change_password} />;
}
