import { ThemeToggle } from "@/components/shared/theme-toggle";

export default function SetPasswordLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen w-full items-center justify-center bg-muted/40 px-4">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">TEA</h1>
          <p className="text-sm text-muted-foreground">
            AIESEC in Bengaluru — Talent Engagement &amp; Analytics
          </p>
        </div>
        {children}
      </div>
    </div>
  );
}
