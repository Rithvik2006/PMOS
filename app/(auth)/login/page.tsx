import { Suspense } from "react";
import { BackLink } from "@/components/shared/back-link";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <>
      <BackLink href="/" label="Back to home" />
      <Suspense>
        <LoginForm />
      </Suspense>
    </>
  );
}
