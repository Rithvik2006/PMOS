"use client";

import { useEffect, useRef } from "react";
import styles from "./final-track.module.css";

const colours = ["#7566ef", "#557dff", "#60cfe8", "#a6e5a3", "#f1d080", "#f3a7bf", "#d182fd"];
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
  pointer: Point, pull: number, variant: number,
) {
  const size = Math.min(width, height);
  const band = size * (variant === 0 ? 0.028 : 0.02);
  const points = Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps;
    const x = width * (-0.16 + 1.32 * t);
    const phase = time * (variant === 0 ? 0.6 : -0.49);
    const base = variant === 0 ? 0.68 - 0.41 * t : 0.93 - 0.32 * t;
    const y = height * (base + Math.sin(t * 7.9 + phase + variant * 2.8) * 0.135
      + Math.sin(t * 16.2 - phase * 0.8) * 0.034);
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
  ctx.globalAlpha = variant === 0 ? 0.055 : 0.032;
  ctx.strokeStyle = "#8c79fa";
  ctx.lineWidth = band * 3.1;
  trace(ctx, points, 0);
  colours.forEach((colour, index) => {
    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    gradient.addColorStop(0, `${colour}25`);
    gradient.addColorStop(0.23, `${colour}af`);
    gradient.addColorStop(0.62, colour);
    gradient.addColorStop(0.88, `${colour}98`);
    gradient.addColorStop(1, `${colour}24`);
    ctx.strokeStyle = gradient;
    const offset = (index - (colours.length - 1) / 2) * band * 0.23;
    ctx.globalAlpha = variant === 0 ? 0.12 : 0.073;
    ctx.lineWidth = band * 0.88;
    trace(ctx, points, offset);
    ctx.globalAlpha = variant === 0 ? 0.48 : 0.29;
    ctx.lineWidth = Math.max(0.6, band * 0.11);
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
      drawStrand(ctx, width, height, time, pointer, pull, 1);
      drawStrand(ctx, width, height, time, pointer, pull, 0);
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
