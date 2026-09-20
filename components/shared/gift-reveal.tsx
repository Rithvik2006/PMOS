"use client";

import { useState } from "react";

// One-off presentation gimmick for a demo video: the whole screen looks
// like the top-down view of a wrapped gift box (four paper quadrants tied
// with a cross-ribbon and a bow in the middle) sitting over the home page.
// An org manager clicks the bow to untie it — ribbon slides apart, the four
// paper panels fly open to the corners — revealing the already-rendered
// home page underneath. All CSS keyframes live in app/globals.css under
// ".gift-reveal-opening".
export function GiftReveal({
  canTrigger,
  children,
}: {
  canTrigger: boolean;
  children: React.ReactNode;
}) {
  const [phase, setPhase] = useState<"closed" | "opening" | "open">(canTrigger ? "closed" : "open");

  function trigger() {
    setPhase("opening");
    setTimeout(() => setPhase("open"), 2200);
  }

  return (
    <>
      {children}
      {phase !== "open" && (
        <div
          className={`fixed inset-0 z-[200] overflow-hidden ${phase === "opening" ? "gift-reveal-opening" : ""}`}
        >
          <div className="gift-panel gift-panel-tl" />
          <div className="gift-panel gift-panel-tr" />
          <div className="gift-panel gift-panel-bl" />
          <div className="gift-panel gift-panel-br" />

          <div className="gift-ribbon-v-top" />
          <div className="gift-ribbon-v-bottom" />
          <div className="gift-ribbon-h-left" />
          <div className="gift-ribbon-h-right" />

          <svg
            viewBox="0 0 200 140"
            className="gift-bow fixed top-1/2 left-1/2"
            style={{ width: "min(28vw, 220px)", height: "auto", transform: "translate(-50%, -50%)" }}
          >
            <ellipse cx="70" cy="70" rx="55" ry="38" transform="rotate(-25 70 70)" fill="#f4c430" />
            <ellipse cx="130" cy="70" rx="55" ry="38" transform="rotate(25 130 70)" fill="#f4c430" />
            <circle cx="100" cy="76" r="26" fill="#e0a800" />
          </svg>

          {phase === "closed" && (
            <button
              type="button"
              onClick={trigger}
              className="bg-primary-foreground text-primary fixed top-[62%] left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium shadow-lg transition-transform hover:scale-105"
            >
              Open the gift
            </button>
          )}
        </div>
      )}
    </>
  );
}
