"use client";

import { useEffect, useRef } from "react";
import styles from "./final-track.module.css";

const spectrum = ["#845fff", "#598aff", "#56e2ec", "#b8ef81", "#ffe187", "#ff94b6", "#ce80ff"];
const cool = ["#705fec", "#6195f6", "#71deed", "#a1f0db", "#a1b9ff"];
const warm = ["#976cff", "#df8dff", "#ff90b8", "#ffd88a", "#bce78b"];
const ribbons = [
  { start: 0.19, end: 0.36, wave: 0.13, phase: 1.3, speed: 0.26, width: 0.078, opacity: 0.23, colours: cool },
  { start: 0.40, end: 0.15, wave: 0.17, phase: 3.3, speed: -0.34, width: 0.043, opacity: 0.28, colours: warm },
  { start: 0.96, end: 0.73, wave: 0.13, phase: 2.6, speed: -0.4, width: 0.048, opacity: 0.42, colours: cool },
  { start: 0.97, end: 0.04, wave: 0.13, phase: 0.2, speed: 0.41, width: 0.105, opacity: 1, colours: spectrum },
  { start: 1.06, end: 0.87, wave: 0.12, phase: 5.2, speed: 0.3, width: 0.033, opacity: 0.37, colours: warm },
] as const;
const steps = 54;

type Point = { x: number; y: number };

function trace(ctx: CanvasRenderingContext2D, points: Point[], offset: number) {
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy) || 1;
    const x = point.x - dy / distance * offset;
    const y = point.y + dx / distance * offset;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function drawStrand(
  ctx: CanvasRenderingContext2D, width: number, height: number, time: number,
  pointer: Point, pull: number, ribbon: (typeof ribbons)[number],
) {
  const size = Math.min(width, height);
  const band = size * ribbon.width;
  const points = Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps;
    const x = width * (-0.16 + 1.32 * t);
    const phase = time * ribbon.speed;
    const sweep = t * t * (3 - 2 * t);
    const base = ribbon.start + (ribbon.end - ribbon.start) * sweep;
    const y = height * (base + Math.sin(t * 8.4 + phase + ribbon.phase) * ribbon.wave
      + Math.sin(t * 15.5 - phase * 0.8 + ribbon.phase) * 0.043);
    const dx = pointer.x - x;
    const dy = pointer.y - y;
    const radius = size * 0.44;
    const response = pull * Math.exp(-(dx * dx + dy * dy * 0.42) / (radius * radius));
    return {
      x: x + dx * response * 0.21,
      y: y + dy * response * 0.58 + Math.sin(t * 14 - time * 1.7) * response * band,
    };
  });

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.globalAlpha = ribbon.opacity * 0.034;
  ctx.strokeStyle = "#8c79fa";
  ctx.lineWidth = band * 2.6;
  trace(ctx, points, 0);
  ribbon.colours.forEach((colour, index) => {
    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    gradient.addColorStop(0, `${colour}25`);
    gradient.addColorStop(0.23, `${colour}af`);
    gradient.addColorStop(0.62, colour);
    gradient.addColorStop(0.88, `${colour}98`);
    gradient.addColorStop(1, `${colour}24`);
    ctx.strokeStyle = gradient;
    const offset = (index / (ribbon.colours.length - 1) - 0.5) * band * 1.45;
    ctx.globalAlpha = ribbon.opacity * 0.19;
    ctx.lineWidth = band * 0.7;
    trace(ctx, points, offset);
    ctx.globalAlpha = ribbon.opacity * 0.38;
    ctx.lineWidth = Math.max(0.6, band * 0.076);
    trace(ctx, points, offset);
  });
  ctx.globalAlpha = 1;
}

export function ColourStrands() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const surface = canvas.current;
    const root = surface?.parentElement;
    const ctx = surface?.getContext("2d");
    if (!surface || !root || !ctx) return;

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
      ctx.clearRect(0, 0, width, height);
      const pointer = { x: current.x * width, y: current.y * height };
      const pull = motion.matches ? strength : 0;
      for (const ribbon of ribbons) drawStrand(ctx, width, height, time, pointer, pull, ribbon);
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
      const scale = Math.min(window.devicePixelRatio || 1, 1.25, 1250 / Math.max(1, width), 900 / Math.max(1, height));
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

  return <canvas className={styles.strands} ref={canvas} aria-hidden="true" />;
}
