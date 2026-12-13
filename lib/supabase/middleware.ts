import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/types/database.types";
import { getArchivedHrefs, isArchivedPath, isOrgManagerUserId } from "@/lib/archived-pages";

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

// Internal Roles forms opened through their shared link (app/apply/[token]).
// The page itself checks the link is real and switched on.
const APPLY_PUBLIC_PREFIX = "/apply/";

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

  // Hand the already-verified identity downstream so getCurrentUser()
  // doesn't need a second auth.getUser() round trip to Supabase for the
  // same request's JWT. Always set (never left to a client-supplied
  // value) — cleared to "" when signed out — since this header is only
  // trustworthy because Proxy is the one setting it, never the browser.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-verified-user-id", user?.id ?? "");
  const cookiesSoFar = supabaseResponse.cookies.getAll();
  supabaseResponse = NextResponse.next({ request: { headers: requestHeaders } });
  cookiesSoFar.forEach((cookie) => supabaseResponse.cookies.set(cookie));

  const pathname = request.nextUrl.pathname;
  const isGamePath = pathname === "/game" || pathname.startsWith("/game/");
  const isPublicPath =
    pathname === "/" ||
    pathname === "/final-track" ||
    PUBLIC_PATHS.some((p) => pathname.startsWith(p)) ||
    REWARDS_PUBLIC_PATHS.includes(pathname) ||
    NEWSLETTER_PUBLIC_PATHS.includes(pathname) ||
    pathname.startsWith(APPLY_PUBLIC_PREFIX);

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

  if (!user && !isPublicPath && !isGamePath) {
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

  // Archived pages (Page Visibility): everyone except org managers gets a
  // plain 404 — the same response as a page that doesn't exist, so nothing
  // reveals it was archived. Checked here, not in a layout, because layouts
  // aren't re-run on client-side navigation. The archived list is cached for a
  // few seconds, and org-manager status is only looked up when a request
  // actually hits an archived path.
  if ((user || isGamePath) && !isPublicPath) {
    const archived = await getArchivedHrefs();
    if (isArchivedPath(pathname, archived) && !(user && await isOrgManagerUserId(user.id))) {
      const url = request.nextUrl.clone();
      url.pathname = "/page-not-found";
      url.search = "";
      const response = NextResponse.rewrite(url);
      supabaseResponse.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
      return response;
    }
  }

  // Forcing a password change before letting a signed-in user reach
  // anything else is handled by the (dashboard) layout instead of here —
  // it already fetches the full user row via getCurrentUser(), so gating
  // there is free, whereas a second DB query in the proxy (which runs on
  // every request, including prefetches) would add a network round trip
  // to every single navigation. See Next's own proxy guidance: "avoid
  // database checks [in Proxy] to prevent performance issues."

  return supabaseResponse;
}
