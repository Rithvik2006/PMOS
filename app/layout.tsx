import type { Metadata } from "next";
import { Geist, JetBrains_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { RippleEffect } from "@/components/shared/ripple-effect";
import { NavigationProgress } from "@/components/shared/navigation-progress";
import { OfflineGameOverlay } from "@/components/shared/offline-game";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TEA — Talent Engagement & Analytics",
  description: "AIESEC in Bengaluru — Talent Engagement & Analytics",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
          themes={[
            "light",
            "dark",
            "high-contrast",
            "retro",
            "minimalist",
            "nature",
            "solarized-dark",
            "nordic-frost",
            "midnight-ocean",
            "rose-quartz",
            "minecraft",
            "terminal",
            "kirik-party",
          ]}
        >
          <NavigationProgress />
          {children}
          <RippleEffect />
          <Toaster />
          <OfflineGameOverlay />
        </ThemeProvider>
      </body>
    </html>
  );
}
