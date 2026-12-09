"use client";

import { useEffect, useRef } from "react";

export function PointerMotion() {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = marker.current?.parentElement;
    if (!root) return;
    const motion = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    let card: HTMLElement | null = null;
    let frame = 0;

    function reset() {
      cancelAnimationFrame(frame);
      card?.removeAttribute("data-lit");
      card = null;
    }

    function move(event: PointerEvent) {
      if (!motion.matches || event.pointerType === "touch") return;
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-track-card]") : null;
      if (!target || target !== card) reset();
      if (!target) return;

      card = target;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const bounds = target.getBoundingClientRect();
        target.style.setProperty("--light-x", `${event.clientX - bounds.left}px`);
        target.style.setProperty("--light-y", `${event.clientY - bounds.top}px`);
        target.setAttribute("data-lit", "");
      });
    }

    root.addEventListener("pointermove", move, { passive: true });
    root.addEventListener("pointerleave", reset);
    motion.addEventListener("change", reset);
    return () => {
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", reset);
      motion.removeEventListener("change", reset);
      reset();
    };
  }, []);

  return <span ref={marker} hidden />;
}
