import type { Metadata } from "next";
import { ThemeToggle } from "@/components/shared/theme-toggle";

// Public — no login required (see APPLY_PUBLIC_PREFIX in
// lib/supabase/middleware.ts). Internal Roles forms opened through their
// shared link.
export const metadata: Metadata = {
  title: "Application form",
  robots: { index: false, follow: false },
};

export default function ApplyLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-muted/40 flex min-h-screen w-full flex-col">
      <header className="bg-background border-b">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <span className="font-semibold tracking-tight">TEA Internal Roles</span>
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8">{children}</main>
      <footer className="text-muted-foreground border-t py-4 text-center text-xs">
        AIESEC in Bengaluru — Talent Engagement & Analytics
      </footer>
    </div>
  );
}
