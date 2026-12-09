"use client";

import { useEffect, useRef } from "react";
import styles from "./final-track.module.css";

// Each light is a soft pool of pigment. Their overlapping gradients form
// the iridescent shape without drawing outlines or individual stripes.
const colours = ["#7055ec", "#49cde4", "#a0dc55", "#ffb653", "#e964d5"];
const pools = [
  { start: .94, end: .06, wave: .13, phase: .5, size: .115, opacity: .8 },
  { start: .12, end: .43, wave: .21, phase: 1.6, size: .15, opacity: .26 },
  { start: .99, end: .89, wave: .15, phase: 3.1, size: .15, opacity: .35 },
] as const;

function createLights() {
  return colours.map((colour) => {
    const light = document.createElement("canvas");
    light.width = light.height = 96;
    const ctx = light.getContext("2d")!;
    const gradient = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    gradient.addColorStop(0, colour);
    gradient.addColorStop(.35, colour + "ba");
    gradient.addColorStop(.65, colour + "43");
    gradient.addColorStop(1, colour + "00");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 96, 96);
    return light;
  });
}

function paintColours(
  ctx: CanvasRenderingContext2D, lights: HTMLCanvasElement[], width: number, height: number,
  time: number, pointerX: number, pointerY: number, pull: number,
) {
  const unit = Math.min(width, height);
  ctx.clearRect(0, 0, width, height);
  for (const pool of pools) {
    const phase = time * .36 + pool.phase;
    const spread = unit * pool.size;
    for (let i = 0; i <= 34; i++) {
      const t = i / 34;
      const turn = t * t * (3 - 2 * t);
      const x = width * (-.12 + t * 1.24);
      const y = height * (pool.start + (pool.end - pool.start) * turn +
        Math.sin(t * 9.6 + phase) * pool.wave + Math.sin(t * 20 - phase) * .041);
      const dx = pointerX - x;
      const dy = pointerY - y;
      const response = pull * Math.exp(-(dx * dx + dy * dy * .52) / ((unit * .48) ** 2));
      const bendX = x + dx * response * .28;
      const bendY = y + dy * response * .7;
      const diameter = spread * (1.12 + .30 * Math.sin(t * 11 + phase) + response * .55);
      ctx.globalAlpha = pool.opacity * (.15 + .14 * Math.sin(Math.PI * t)) * (1 + response * .42);
      for (const [index, light] of lights.entries()) {
        const offset = (index - 2) * spread * (.29 + .05 * Math.sin(t * 10 + phase));
        ctx.drawImage(light, bendX - diameter / 2, bendY + offset - diameter / 2, diameter, diameter);
      }
    }
  }
  ctx.globalAlpha = 1;
}

export function ColourField() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const surface = canvas.current;
    const root = surface?.parentElement;
    const ctx = surface?.getContext("2d");
    if (!surface || !root || !ctx) return;
    const lights = createLights();

    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    const target = { x: 0.52, y: 0.55 };
    const current = { ...target };
    let strength = 0;
    let engaged = false;
    let frame = 0;
    let last = 0;
    let time = 0;

    function paint(delta: number) {
      if (!surface || !ctx) return;
      const easing = 1 - Math.exp(-delta * 7);
      if (motion.matches) {
        current.x += (target.x - current.x) * easing;
        current.y += (target.y - current.y) * easing;
        strength += ((engaged ? 1 : 0) - strength) * easing;
        time += delta;
      }
      const { width, height } = surface;
      paintColours(ctx, lights, width, height, time, current.x * width, current.y * height, motion.matches ? strength : 0);
    }

    function tick(now: number) {
      if (now - last >= 30) {
        paint(last ? Math.min(0.06, (now - last) / 1000) : 0);
        last = now;
      }
      frame = requestAnimationFrame(tick);
    }

    function sync() {
      cancelAnimationFrame(frame);
      last = 0;
      paint(0);
      if (motion.matches && !document.hidden) frame = requestAnimationFrame(tick);
    }

    function resize() {
      if (!surface) return;
      const { width, height } = surface.getBoundingClientRect();
      const scale = Math.min(window.devicePixelRatio || 1, 1.25, 780 / Math.max(1, width), 560 / Math.max(1, height));
      surface.width = Math.max(1, Math.round(width * scale));
      surface.height = Math.max(1, Math.round(height * scale));
      paint(0);
    }

    function move(event: PointerEvent) {
      if (event.pointerType === "touch" || !motion.matches || !surface) return;
      const bounds = surface.getBoundingClientRect();
      target.x = (event.clientX - bounds.left) / bounds.width;
      target.y = (event.clientY - bounds.top) / bounds.height;
      engaged = true;
    }

    function leave() { engaged = false; }

    const observer = new ResizeObserver(resize);
    observer.observe(surface);
    root.addEventListener("pointermove", move, { passive: true });
    root.addEventListener("pointerleave", leave);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    resize();
    sync();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
    };
  }, []);

  return <canvas className={styles.colourField} ref={canvas} aria-hidden="true" />;
}
