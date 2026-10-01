import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { BackLink } from "@/components/shared/back-link";
import { SetPasswordForm } from "./set-password-form";
import { SignOutBackToHome } from "./back-to-home";

export default async function SetPasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <>
      {user.must_change_password ? <SignOutBackToHome /> : <BackLink href="/" label="Back to home" />}
      <SetPasswordForm forced={user.must_change_password} />
    </>
  );
}
