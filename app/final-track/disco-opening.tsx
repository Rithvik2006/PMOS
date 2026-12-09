"use client";

import { useEffect, useRef } from "react";
import { ArrowDown } from "lucide-react";
import styles from "./final-track.module.css";

const TAU = Math.PI * 2;
const TILT = 0.18;
const PALETTE = [189, 201, 224, 248, 272, 301];
const TILES = Array.from({ length: 22 }, (_, row) => {
  const top = Math.PI * row / 22;
  const bottom = Math.PI * (row + 1) / 22;
  const columns = Math.max(6, Math.round(45 * Math.sin((top + bottom) / 2)));
  return Array.from({ length: columns }, (_, column) => {
    const left = TAU * column / columns;
    const right = TAU * (column + 1) / columns;
    const point = (latitude: number, longitude: number) => {
      const sin = Math.sin(latitude);
      return [sin * Math.cos(longitude), Math.cos(latitude), sin * Math.sin(longitude)] as const;
    };
    const gap = 0.006;
    return {
      corners: [
        point(top + gap, left + gap), point(top + gap, right - gap),
        point(bottom - gap, right - gap), point(bottom - gap, left + gap),
      ],
      center: point((top + bottom) / 2, (left + right) / 2),
      tint: (row * 17 + column * 29) % PALETTE.length,
      variation: (row * 13 + column * 7) % 9,
    };
  });
}).flat();

function paintBall(ctx: CanvasRenderingContext2D, size: number, angle: number, progress: number) {
  ctx.clearRect(0, 0, size, size);
  const center = size / 2;
  const radius = size * (0.37 + progress * 0.09);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const tiltSin = Math.sin(TILT);
  const tiltCos = Math.cos(TILT);
  const project = ([x, y, z]: readonly [number, number, number]) => {
    const depth = x * sin + z * cos;
    return [x * cos - z * sin, y * tiltCos - depth * tiltSin, y * tiltSin + depth * tiltCos];
  };
  ctx.fillStyle = "#110e21";
  ctx.beginPath();
  ctx.arc(center, center, radius + 1, 0, TAU);
  ctx.fill();

  for (const tile of TILES) {
    const [x, y, depth] = project(tile.center);
    if (depth <= 0.015) continue;
    const key = Math.max(0, 1 - ((x + 0.43) ** 2 + (y - 0.37) ** 2) * 4);
    const edge = Math.max(0, 1 - ((x - 0.62) ** 2 + (y + 0.42) ** 2) * 6);
    const sparkle = tile.variation === 8 ? 13 * Math.max(0, Math.sin(angle * 5 + x * 8 + y * 3)) : 0;
    const brightness = 12 + depth * 17 + tile.variation * 2.2 + key * 52 + edge * 44 + sparkle;
    ctx.fillStyle = `hsl(${PALETTE[tile.tint]} ${35 + edge * 40}% ${Math.min(94, brightness)}%)`;
    ctx.beginPath();
    for (const [index, corner] of tile.corners.entries()) {
      const [px, py] = project(corner);
      const left = center + px * radius;
      const top = center - py * radius;
      if (index === 0) ctx.moveTo(left, top);
      else ctx.lineTo(left, top);
    }
    ctx.closePath();
    ctx.fill();
  }
}

export function DiscoOpening() {
  const opening = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = opening.current;
    const scene = stage.current;
    const surface = canvas.current;
    const ctx = surface?.getContext("2d");
    if (!root || !scene || !surface || !ctx) return;
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    let visible = true;
    let frame = 0;
    let lastDraw = -Infinity;

    function render(now: number) {
      if (!root || !scene || !surface || !ctx) return;
      if (motion.matches && visible) frame = requestAnimationFrame(render);
      if (now - lastDraw < 31) return;
      lastDraw = now;
      const distance = root.offsetHeight - scene.offsetHeight;
      const progress = motion.matches && distance > 0
        ? Math.max(0, Math.min(1, -root.getBoundingClientRect().top / distance))
        : 0;
      const fade = Math.max(0, (progress - 0.48) / 0.52);
      scene.style.setProperty("--exit", String(fade));
      scene.style.setProperty("--drift", `${progress * -8}vh`);
      paintBall(ctx, surface.width, motion.matches ? now * 0.00047 + progress * 2.1 : 0.9, progress);
    }

    function refresh() {
      cancelAnimationFrame(frame);
      lastDraw = -Infinity;
      if (visible || !motion.matches) frame = requestAnimationFrame(render);
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });
    observer.observe(root);
    motion.addEventListener("change", refresh);
    refresh();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      motion.removeEventListener("change", refresh);
    };
  }, []);

  return (
    <div className={styles.opening} ref={opening} id="top">
      <div className={styles.discoStage} ref={stage}>
        <div className={styles.discoHeader}>
          <span className={styles.brand}>AIESEC IN BENGALURU</span>
          <span className={styles.eyebrow}>7–31 December 2026</span>
        </div>
        <div className={styles.discoVisual} aria-hidden="true">
          <canvas ref={canvas} width={768} height={768} />
        </div>
        <div className={styles.discoCaption}>
          <h1>The Final Track<span>.</span></h1>
          <a href="#campaign-details">Explore the campaign <ArrowDown size={16} aria-hidden="true" /></a>
        </div>
      </div>
    </div>
  );
}
