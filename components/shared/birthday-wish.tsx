"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Heart } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const CONFETTI_COLORS = ["var(--primary)", "#F4B400", "#0F9D58", "#DB4437", "#4285F4", "#F06292"];

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

// Whether this year's wish was already shown (per browser), read without a
// setState-in-effect so the server render (nothing seen) matches.
const seenKey = (year: string) => `tea-birthday-wished-${year}`;
function readSeen(year: string) {
  try {
    return window.localStorage.getItem(seenKey(year)) === "1";
  } catch {
    return false;
  }
}

// A happy-birthday card, shown once on the person's birthday (India time).
export function BirthdayWish({ name, avatarUrl, year }: { name: string; avatarUrl: string | null; year: string }) {
  const alreadySeen = useSyncExternalStore(
    () => () => {},
    () => readSeen(year),
    () => true, // server: don't render the dialog
  );
  const [dismissed, setDismissed] = useState(false);
  // Open a moment after the page has loaded (and React has taken over the
  // server HTML), so the modal doesn't touch the page mid-hydration.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 600);
    return () => window.clearTimeout(t);
  }, []);
  const open = ready && !alreadySeen && !dismissed;
  const firstName = name.split(" ")[0];

  function close() {
    setDismissed(true);
    try {
      window.localStorage.setItem(seenKey(year), "1");
    } catch {
      // Blocked storage: it may show again on the next page load.
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="overflow-hidden p-0 sm:max-w-3xl" showCloseButton>
        <div className="relative grid md:grid-cols-[2fr_3fr]">
          {/* Confetti */}
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden">
            {Array.from({ length: 28 }, (_, i) => (
              <span
                key={i}
                className="birthday-confetti absolute top-[-12px] block h-2.5 w-1.5 rounded-[1px]"
                style={{
                  left: `${(i * 37) % 100}%`,
                  background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                  animationDelay: `${(i % 7) * 0.35}s`,
                  animationDuration: `${3.2 + (i % 5) * 0.6}s`,
                }}
              />
            ))}
          </div>

          {/* Left: who */}
          <div className="bg-primary/10 flex flex-col items-center justify-center gap-3 px-6 py-8 text-center">
            <div className="ring-background rounded-full ring-4 shadow-lg">
              <Avatar className="size-28">
                <AvatarImage src={avatarUrl ?? undefined} alt={name} className="object-cover" />
                <AvatarFallback className="bg-primary text-primary-foreground text-3xl">{initials(name)}</AvatarFallback>
              </Avatar>
            </div>
            <p className="label-caps text-primary tracking-[0.3em]">Happy</p>
            <DialogTitle className="text-primary -mt-2 font-heading text-5xl font-bold italic leading-none">Birthday!</DialogTitle>
            <span className="bg-primary text-primary-foreground rounded-full px-5 py-1.5 text-sm font-semibold">{name}</span>
          </div>

          {/* Right: the wish */}
          <div className="bg-primary text-primary-foreground flex flex-col justify-center gap-4 px-8 py-8">
            <h2 className="font-heading text-2xl font-semibold leading-tight">Wishing you an amazing year ahead, {firstName}!</h2>
            <DialogDescription className="text-primary-foreground/90 space-y-1.5 text-sm leading-relaxed">
              <span className="block">Today is all about celebrating you!</span>
              <span className="block">
                May this year bring countless opportunities, unforgettable memories, meaningful friendships and moments
                that make you smile every day.
              </span>
              <span className="block">Keep dreaming big, embrace every challenge, and continue creating impact.</span>
            </DialogDescription>
            <blockquote className="rounded-lg border border-white/30 bg-white/10 px-4 py-3 text-center text-sm italic">
              &ldquo;Every year is another opportunity to grow, lead and create unforgettable memories.&rdquo;
            </blockquote>
            <div className="text-right">
              <p className="text-primary-foreground/80 flex items-center justify-end gap-1.5 text-sm">
                With lots of <Heart className="size-4 fill-[#F06292] text-[#F06292]" />
              </p>
              <p className="font-heading text-xl font-semibold">Your AIESEC Family</p>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
