"use client";

import { useEffect } from "react";

// A single document-level listener drives the ripple for every button/link
// in the app, instead of wiring it into each component individually — cheap
// (no React state, no re-renders) and automatically covers new buttons as
// they're added anywhere in the tree.
const TARGET_SELECTOR = "button, a, [role='button'], [data-slot='button']";

export function RippleEffect() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    function onPointerDown(e: PointerEvent) {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(TARGET_SELECTOR);
      if (!target || target.hasAttribute("disabled") || target.getAttribute("aria-disabled") === "true") return;

      const rect = target.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      // Diameter large enough that the ripple reaches every corner from
      // wherever it was clicked, so it always fully covers the element.
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const maxDist = Math.max(
        Math.hypot(x, y),
        Math.hypot(rect.width - x, y),
        Math.hypot(x, rect.height - y),
        Math.hypot(rect.width - x, rect.height - y),
      );
      const size = maxDist * 2;

      // getComputedStyle returns a live view, not a snapshot — reading it
      // again inside the animationend callback below would reflect the
      // "relative"/"hidden" we're about to set instead of the original
      // value, so the wasStatic/wasVisible booleans are captured now.
      const computed = getComputedStyle(target);
      const wasStatic = computed.position === "static";
      const wasVisibleOverflow = computed.overflow === "visible";
      const priorPosition = target.style.position;
      const priorOverflow = target.style.overflow;
      if (wasStatic) target.style.position = "relative";
      if (wasVisibleOverflow) target.style.overflow = "hidden";

      const span = document.createElement("span");
      span.className = "ripple-span";
      span.style.width = `${size}px`;
      span.style.height = `${size}px`;
      span.style.left = `${x - size / 2}px`;
      span.style.top = `${y - size / 2}px`;
      target.appendChild(span);

      span.addEventListener(
        "animationend",
        () => {
          span.remove();
          // Only restore inline styles we actually set, so we never clobber
          // a position/overflow the element's own className already needs.
          if (wasStatic) target.style.position = priorPosition;
          if (wasVisibleOverflow) target.style.overflow = priorOverflow;
        },
        { once: true },
      );
    }

    document.addEventListener("pointerdown", onPointerDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  return null;
}
