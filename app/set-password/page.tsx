import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { BackLink } from "@/components/shared/back-link";
import { SetPasswordForm } from "./set-password-form";

export default async function SetPasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <>
      <BackLink href="/" label="Back to home" />
      <SetPasswordForm forced={user.must_change_password} />
    </>
  );
}
