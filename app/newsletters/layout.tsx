import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/shared/theme-toggle";

// Public — no login required (see NEWSLETTER_PUBLIC_PATHS in
// lib/supabase/middleware.ts). Mirrors app/rewards/layout.tsx.
export default function NewslettersPublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-muted/40 flex min-h-screen w-full flex-col">
      <header className="bg-background border-b">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link href="/newsletters" className="font-semibold tracking-tight">
            TEA Newsletters
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/" className="text-muted-foreground hover:text-foreground flex items-center gap-1">
              <ArrowLeft className="size-4" />
              TEA Home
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
