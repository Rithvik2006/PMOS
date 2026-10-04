"use client";

import { Suspense, useCallback, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// A thin primary-colour bar across the top while a page is loading. loading.tsx
// covers moving between pages, but not changes that only touch the query
// string (month / week / department switches on the same page), where Next
// keeps the old screen up until the new one is ready — this bar is the
// feedback for those, and for any slow link.
//
// It starts on a click of an internal link and finishes when the URL changes.
// The bar is driven directly through a ref (transform + opacity only) rather
// than React state, so it never re-renders the page.
function Progress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const key = `${pathname}?${search}`;

  const barRef = useRef<HTMLDivElement>(null);
  const failsafe = useRef<number | undefined>(undefined);
  const lastKey = useRef(key);

  const finish = useCallback(() => {
    const el = barRef.current;
    if (!el) return;
    window.clearTimeout(failsafe.current);
    el.style.transition = "transform 200ms ease-out, opacity 300ms ease 200ms";
    el.style.transform = "scaleX(1)";
    el.style.opacity = "0";
  }, []);

  const start = useCallback(() => {
    const el = barRef.current;
    if (!el) return;
    window.clearTimeout(failsafe.current);
    el.style.transition = "none";
    el.style.opacity = "1";
    el.style.transform = "scaleX(0.08)";
    void el.offsetWidth; // commit the reset before animating
    el.style.transition = "transform 8s cubic-bezier(0.1, 0.6, 0.2, 1)";
    el.style.transform = "scaleX(0.9)";
    // If the navigation never lands (cancelled, blocked), don't leave it hanging.
    failsafe.current = window.setTimeout(finish, 15000);
  }, [finish]);

  // URL changed → the new screen has arrived.
  useEffect(() => {
    if (lastKey.current === key) return;
    lastKey.current = key;
    finish();
  }, [key, finish]);

  // Start on clicks of internal links that will actually change the URL.
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>("a[href]");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return; // same page / hash jump
      start();
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [start]);

  return (
    <div
      ref={barRef}
      aria-hidden
      className="bg-primary pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5 origin-left opacity-0"
      style={{ transform: "scaleX(0)" }}
    />
  );
}

export function NavigationProgress() {
  // useSearchParams() needs a Suspense boundary.
  return (
    <Suspense fallback={null}>
      <Progress />
    </Suspense>
  );
}
