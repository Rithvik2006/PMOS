import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { AuthenticatedDashboard } from "@/components/shared/authenticated-dashboard";
import { redirect } from "next/navigation";
import { getGuestPlayer, MAX_GAME_NAME_LENGTH } from "@/lib/games/session";
import { GuestNameForm } from "./guest-name-form";

export default async function GamesLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (user) {
    if (user.must_change_password) redirect("/set-password");
    return <AuthenticatedDashboard user={user}>{children}</AuthenticatedDashboard>;
  }

  const guest = await getGuestPlayer();
  return (
    <div>
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link href="/game" className="font-semibold">AIESEC Games</Link>
          {guest && <p className="text-muted-foreground text-sm">Playing as <span className="font-medium text-foreground">{guest.full_name}</span></p>}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {guest ? children : <GuestNameForm maxNameLength={MAX_GAME_NAME_LENGTH} />}
      </main>
    </div>
  );
}
