import { redirect } from "next/navigation";

// The middleware (lib/supabase/middleware.ts) redirects "/" straight to
// "/dashboard" for authenticated users and to "/login" for everyone else
// before this ever renders — this is just a safety-net fallback.
export default function RootPage() {
  redirect("/login");
}
