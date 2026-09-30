"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import {
  Sun,
  Moon,
  Monitor,
  Contrast,
  Gamepad2,
  Minus,
  Leaf,
  Sunset,
  Snowflake,
  Waves,
  Rose,
  Box,
  SquareTerminal,
  Crown,
  MousePointerClick,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
  { value: "high-contrast", label: "High Contrast", icon: Contrast },
  { value: "retro", label: "Retro / Vintage", icon: Gamepad2 },
  { value: "minimalist", label: "Minimalist", icon: Minus },
  { value: "nature", label: "Nature / Earthy", icon: Leaf },
  { value: "solarized-dark", label: "Solarized Dark", icon: Sunset },
  { value: "nordic-frost", label: "Nordic Frost", icon: Snowflake },
  { value: "midnight-ocean", label: "Midnight Ocean", icon: Waves },
  { value: "rose-quartz", label: "Roohafza", icon: Rose },
  { value: "minecraft", label: "Minecraft", icon: Box },
  { value: "terminal", label: "Terminal", icon: SquareTerminal },
  { value: "kirik-party", label: "Kirik Party", icon: Crown },
] as const;

const FUN_CURSORS_KEY = "fun-cursors";

// A separate opt-in from the theme itself — picking "Kirik Party" etc.
// only changes colors; the themed cursor (app/globals.css's
// .fun-cursors.<theme> rules) only shows once this is switched on too.
// Persisted in localStorage since it's a per-viewer, per-browser
// preference, same rationale as any other client-only UI toggle.
function useFunCursors() {
  const [enabled, setEnabled] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      setEnabled(localStorage.getItem(FUN_CURSORS_KEY) === "true");
    } catch {
      // Private browsing / storage blocked — just stays off.
    }
  }, []);

  useEffect(() => {
    if (!mounted) return;
    document.documentElement.classList.toggle("fun-cursors", enabled);
    try {
      localStorage.setItem(FUN_CURSORS_KEY, String(enabled));
    } catch {
      // Nothing to persist to — the toggle still works for this page load.
    }
  }, [enabled, mounted]);

  return [enabled, setEnabled] as const;
}

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [funCursors, setFunCursors] = useFunCursors();

  // Avoids a hydration mismatch: the resolved theme is unknown on the
  // server, so render a neutral icon until the client has mounted.
  useEffect(() => setMounted(true), []);
  const current = OPTIONS.find((o) => o.value === theme) ?? OPTIONS[2];
  const Icon = mounted ? current.icon : Monitor;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Change theme" />}>
        <Icon className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {OPTIONS.map(({ value, label, icon: OptionIcon }) => (
          <DropdownMenuItem key={value} onClick={() => setTheme(value)}>
            <OptionIcon className="size-4" />
            {label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem checked={funCursors} onCheckedChange={setFunCursors}>
          <MousePointerClick className="size-4" />
          Fun cursors
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
