import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/types/database.types";

const PUBLIC_PATHS = ["/login", "/reset-password", "/forgot-password", "/auth/callback"];

// "/" is public separately (not folded into PUBLIC_PATHS) because these are
// matched with startsWith — "/" would then match every path.

// The 4 public Rewards & Recognition pages (app/rewards/*) — exact matches,
// not a startsWith("/rewards") prefix, so the authenticated award/approval
// console at /rewards/console* (app/(dashboard)/rewards/console/*) stays
// behind login.
const REWARDS_PUBLIC_PATHS = [
  "/rewards",
  "/rewards/metrics",
  "/rewards/leaderboard",
  "/rewards/recognitions",
  "/rewards/peer",
];

// The public Newsletters page (app/newsletters/page.tsx) — exact match, so
// the org-manager console at /newsletters/console (app/(dashboard)/newsletters/console)
// stays behind login.
const NEWSLETTER_PUBLIC_PATHS = ["/newsletters"];

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isPublicPath =
    pathname === "/" ||
    PUBLIC_PATHS.some((p) => pathname.startsWith(p)) ||
    REWARDS_PUBLIC_PATHS.includes(pathname) ||
    NEWSLETTER_PUBLIC_PATHS.includes(pathname);

  // Any redirect below must carry the cookies collected on supabaseResponse
  // (set via setAll above) — Supabase rotates refresh tokens on use, so a
  // redirect response built fresh (dropping those Set-Cookie headers) would
  // discard the just-rotated token. The browser then replays the
  // now-invalidated old refresh token next request, auth fails, and every
  // redirect starts flapping between authenticated/unauthenticated forever.
  function redirectWithSession(url: URL) {
    const response = NextResponse.redirect(url);
    supabaseResponse.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
    return response;
  }

  if (!user && !isPublicPath) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("redirectTo", pathname);
    return redirectWithSession(url);
  }

  if (user && (pathname === "/login" || pathname === "/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return redirectWithSession(url);
  }

  // Force a password change before letting a signed-in user reach anything
  // else — new accounts (and accounts an admin just reset) start with a
  // password someone else chose for them, not one only the user knows.
  if (user && !isPublicPath && pathname !== "/set-password") {
    const { data: profile } = await supabase
      .from("users")
      .select("must_change_password")
      .eq("id", user.id)
      .single();

    if (profile?.must_change_password) {
      const url = request.nextUrl.clone();
      url.pathname = "/set-password";
      url.search = "";
      return redirectWithSession(url);
    }
  }

  return supabaseResponse;
}
