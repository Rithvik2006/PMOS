import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/shared/theme-toggle";

// Public — no login required (see REWARDS_PUBLIC_PATHS in
// lib/supabase/middleware.ts). Deliberately minimal: no sidebar, just a
// small nav bar + footer, matching the (auth) layout's simplicity.
export default function RewardsPublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-muted/40 flex min-h-screen w-full flex-col">
      <header className="bg-background border-b">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
          <Link href="/rewards" className="font-semibold tracking-tight">
            TEA Rewards & Recognition
          </Link>
          <nav className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <Link href="/" className="text-muted-foreground hover:text-foreground flex items-center gap-1">
              <ArrowLeft className="size-4" />
              TEA Home
            </Link>
            <Link href="/rewards" className="hover:underline">
              Framework
            </Link>
            <Link href="/rewards/metrics" className="hover:underline">
              Metrics
            </Link>
            <Link href="/rewards/leaderboard" className="hover:underline">
              Leaderboard
            </Link>
            <Link href="/rewards/recognitions" className="hover:underline">
              Recognitions
            </Link>
            <Link href="/rewards/peer" className="hover:underline">
              Peer Recognition
            </Link>
            <Link href="/final-track" className="hover:underline">
              The Final Track
            </Link>
            <ThemeToggle />
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
      <footer className="text-muted-foreground border-t py-4 text-center text-xs">
        AIESEC in Bengaluru — Talent Engagement & Analytics
      </footer>
    </div>
  );
}
