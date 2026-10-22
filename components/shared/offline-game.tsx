"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { WifiOff, Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";

// Chrome's "No internet" dino game, AIESEC edition: the walking person from
// the AIESEC logo dodges suitcases, passports and planes. Shown over the
// whole app whenever the browser goes offline (there's no service worker,
// so a hard reload while offline still gets the browser's own page — this
// covers losing the connection while TEA is already open).

const WIDTH = 600;
const HEIGHT = 170;
const GROUND_Y = 150;
const PLAYER_X = 40;
const GRAVITY = 0.62;
const JUMP_VELOCITY = -10.6;
const START_SPEED = 6;
const MAX_SPEED = 13;
const HIGH_SCORE_KEY = "tea-offline-game-high-score";

type ObstacleKind = "suitcase" | "passport" | "luggage" | "plane";
type Obstacle = { kind: ObstacleKind; x: number; y: number; w: number; h: number };
type Cloud = { x: number; y: number };

const GROUND_OBSTACLES: Record<Exclude<ObstacleKind, "plane">, { w: number; h: number }> = {
  suitcase: { w: 22, h: 28 },
  passport: { w: 17, h: 23 },
  luggage: { w: 42, h: 30 },
};

// Plane heights: low (jump it), mid (duck under it), high (flies over you).
const PLANE_TOPS = [GROUND_Y - 24, GROUND_Y - 50, GROUND_Y - 82];

function readHighScore() {
  try {
    return Number(window.localStorage.getItem(HIGH_SCORE_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeHighScore(score: number) {
  try {
    window.localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    // Private mode / blocked storage — the high score just won't persist.
  }
}

// The AIESEC walker — the exact silhouette from the logo, cut into three
// layers (public/aiesec-walker-{body,back-leg,front-leg}.png, 100×176)
// so the legs can swing from the hips. At stride 0 it's the logo pose.
const SPRITE_W = 100;
const SPRITE_H = 176;
const PLAYER_H = 44;
const PLAYER_SCALE = PLAYER_H / SPRITE_H;
// Hip pivots and hip→foot vectors, in sprite pixels.
const BACK_HIP = { x: 35.1, y: 88.1 };
const FRONT_HIP = { x: 45.5, y: 88.1 };
const BACK_FOOT = { x: -19.8, y: 87.3 };
const FRONT_FOOT = { x: 45.2, y: 77.3 };
const MAX_STRIDE = 0.96; // radians — legs pass each other at the peak

type WalkerSprites = { body: HTMLImageElement; backLeg: HTMLImageElement; frontLeg: HTMLImageElement };

function loadWalkerSprites(): WalkerSprites {
  const load = (name: string) => {
    const img = new Image();
    img.src = `/aiesec-walker-${name}.png`;
    return img;
  };
  return { body: load("body"), backLeg: load("back-leg"), frontLeg: load("front-leg") };
}

// (x, bottom) is where the feet touch the ground; stride 0..1 is how far
// the legs have swung from the logo pose towards passing each other.
function drawPlayer(ctx: CanvasRenderingContext2D, sprites: WalkerSprites, x: number, bottom: number, stride: number, ducking: boolean) {
  if (![sprites.body, sprites.backLeg, sprites.frontLeg].every((i) => i.complete && i.naturalWidth > 0)) return;
  const angle = stride * MAX_STRIDE;
  // Canvas rotation: front leg swings clockwise (+), back leg counter (−).
  const footDrop = (v: { x: number; y: number }, a: number) => v.x * Math.sin(a) + v.y * Math.cos(a);
  // Straighter legs reach lower — lift the body so the lowest foot stays on the ground.
  const lift = Math.max(footDrop(BACK_FOOT, -angle), footDrop(FRONT_FOOT, angle)) - BACK_FOOT.y;

  ctx.save();
  ctx.translate(x, bottom);
  if (ducking) {
    ctx.rotate(0.35);
    ctx.scale(1.05, 0.66);
  }
  ctx.scale(PLAYER_SCALE, PLAYER_SCALE);
  ctx.translate(0, -SPRITE_H - lift);

  const drawLeg = (img: HTMLImageElement, hip: { x: number; y: number }, a: number) => {
    ctx.save();
    ctx.translate(hip.x, hip.y);
    ctx.rotate(a);
    ctx.translate(-hip.x, -hip.y);
    ctx.drawImage(img, 0, 0, SPRITE_W, SPRITE_H);
    ctx.restore();
  };
  drawLeg(sprites.backLeg, BACK_HIP, -angle);
  ctx.drawImage(sprites.body, 0, 0, SPRITE_W, SPRITE_H);
  drawLeg(sprites.frontLeg, FRONT_HIP, angle);
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSuitcase(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, ink: string, bg: string) {
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.5;
  // Handle.
  ctx.beginPath();
  ctx.moveTo(x + w * 0.32, y + 6);
  ctx.lineTo(x + w * 0.32, y + 1);
  ctx.lineTo(x + w * 0.68, y + 1);
  ctx.lineTo(x + w * 0.68, y + 6);
  ctx.stroke();
  roundRect(ctx, x, y + 6, w, h - 6, 3);
  ctx.fill();
  // Straps.
  ctx.fillStyle = bg;
  ctx.fillRect(x + w * 0.25, y + 8, 2, h - 10);
  ctx.fillRect(x + w * 0.75 - 2, y + 8, 2, h - 10);
}

function drawPassport(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, ink: string, bg: string) {
  ctx.fillStyle = ink;
  roundRect(ctx, x, y, w, h, 2);
  ctx.fill();
  // Globe emblem.
  ctx.strokeStyle = bg;
  ctx.lineWidth = 1.3;
  const cx = x + w / 2;
  const cy = y + h * 0.42;
  ctx.beginPath();
  ctx.arc(cx, cy, w * 0.27, 0, Math.PI * 2);
  ctx.moveTo(cx - w * 0.27, cy);
  ctx.lineTo(cx + w * 0.27, cy);
  ctx.moveTo(cx, cy - w * 0.27);
  ctx.ellipse(cx, cy, w * 0.11, w * 0.27, 0, -Math.PI / 2, Math.PI * 1.5);
  ctx.stroke();
  ctx.fillStyle = bg;
  ctx.fillRect(x + w * 0.25, y + h * 0.78, w * 0.5, 1.5);
}

function drawPlane(ctx: CanvasRenderingContext2D, x: number, y: number, frame: number, ink: string) {
  ctx.fillStyle = ink;
  // Fuselage, nose pointing left (towards the player).
  ctx.beginPath();
  ctx.moveTo(x, y + 9);
  ctx.quadraticCurveTo(x + 2, y + 5, x + 9, y + 5);
  ctx.lineTo(x + 36, y + 5);
  ctx.lineTo(x + 42, y);
  ctx.lineTo(x + 44, y);
  ctx.lineTo(x + 42, y + 12);
  ctx.lineTo(x + 9, y + 12);
  ctx.quadraticCurveTo(x + 2, y + 12, x, y + 9);
  ctx.fill();
  // Wing — flickers between two angles like the original's flapping birds.
  ctx.beginPath();
  if (frame === 0) {
    ctx.moveTo(x + 16, y + 8);
    ctx.lineTo(x + 27, y + 18);
    ctx.lineTo(x + 31, y + 18);
    ctx.lineTo(x + 26, y + 8);
  } else {
    ctx.moveTo(x + 16, y + 9);
    ctx.lineTo(x + 25, y + 15);
    ctx.lineTo(x + 30, y + 15);
    ctx.lineTo(x + 26, y + 9);
  }
  ctx.fill();
}

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, ink: string) {
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.moveTo(x, y + 10);
  ctx.lineTo(x + 40, y + 10);
  ctx.arc(x + 32, y + 6, 5, 0, -Math.PI, true);
  ctx.arc(x + 20, y + 4, 8, 0, -Math.PI, true);
  ctx.arc(x + 8, y + 7, 4, 0, -Math.PI, true);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function hitbox(o: Obstacle) {
  if (o.kind === "plane") return { x: o.x + 2, y: o.y + 4, w: o.w - 6, h: o.h - 6 };
  return { x: o.x + 2, y: o.y + 4, w: o.w - 4, h: o.h - 4 };
}

function overlaps(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

type GameState = {
  status: "ready" | "running" | "over";
  playerY: number; // feet height above ground (0 = on the ground)
  velocity: number;
  ducking: boolean;
  speed: number;
  distance: number;
  obstacles: Obstacle[];
  clouds: Cloud[];
  nextSpawnIn: number;
  highScore: number;
  flashUntil: number;
};

function freshState(highScore: number): GameState {
  return {
    status: "ready",
    playerY: 0,
    velocity: 0,
    ducking: false,
    speed: START_SPEED,
    distance: 0,
    obstacles: [],
    clouds: [
      { x: 120, y: 30 },
      { x: 380, y: 55 },
    ],
    nextSpawnIn: 320,
    highScore,
    flashUntil: 0,
  };
}

export function AiesecRunnerGame({
  active,
  initialHighScore = 0,
  onRunStart,
  onGameOver,
}: {
  active: boolean;
  // e.g. the player's best from the leaderboard, so HI shows on any device.
  initialHighScore?: number;
  // Leaderboard hooks (the /game page); the offline screen leaves them out.
  onRunStart?: () => void;
  onGameOver?: (score: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState | null>(null);
  const callbacks = useRef({ onRunStart, onGameOver });
  useEffect(() => {
    callbacks.current = { onRunStart, onGameOver };
  }, [onRunStart, onGameOver]);
  const initialHighScoreRef = useRef(initialHighScore);

  const jump = useCallback(() => {
    const s = stateRef.current;
    if (!s) return;
    if (s.status === "ready" || s.status === "over") {
      stateRef.current = { ...freshState(s.highScore), status: "running" };
      callbacks.current.onRunStart?.();
      return;
    }
    if (s.playerY === 0) s.velocity = JUMP_VELOCITY;
  }, []);

  const setDucking = useCallback((ducking: boolean) => {
    const s = stateRef.current;
    if (!s || s.status !== "running") return;
    s.ducking = ducking;
    // Ducking mid-air drops you faster, like the original.
    if (ducking && s.playerY < 0) s.velocity = Math.max(s.velocity, 6);
  }, []);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    stateRef.current ??= freshState(Math.max(readHighScore(), initialHighScoreRef.current));
    const sprites = loadWalkerSprites();

    const dpr = window.devicePixelRatio || 1;
    canvas.width = WIDTH * dpr;
    canvas.height = HEIGHT * dpr;

    function onKeyDown(e: KeyboardEvent) {
      // Don't steal Space/arrows from text fields elsewhere on the page.
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        e.preventDefault();
        if (!e.repeat) jump();
      } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
        e.preventDefault();
        setDucking(true);
      }
    }
    function onKeyUp(e: KeyboardEvent) {
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") setDucking(false);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    let raf = 0;
    let last = performance.now();

    function spawn(s: GameState) {
      const score = Math.floor(s.distance / 10);
      if (score > 250 && Math.random() < 0.3) {
        const top = PLANE_TOPS[Math.floor(Math.random() * PLANE_TOPS.length)];
        s.obstacles.push({ kind: "plane", x: WIDTH + 10, y: top - 18, w: 44, h: 18 });
      } else {
        const kinds = score > 120 ? (["suitcase", "passport", "luggage"] as const) : (["suitcase", "passport"] as const);
        const kind = kinds[Math.floor(Math.random() * kinds.length)];
        const { w, h } = GROUND_OBSTACLES[kind];
        s.obstacles.push({ kind, x: WIDTH + 10, y: GROUND_Y - h, w, h });
      }
      // Gap scales with speed so jumps stay possible as it speeds up.
      s.nextSpawnIn = s.speed * (34 + Math.random() * 40);
    }

    function update(s: GameState, step: number) {
      if (s.status !== "running") return;
      s.speed = Math.min(MAX_SPEED, s.speed + 0.0016 * step);
      const dx = s.speed * step;
      s.distance += dx;

      const prevHundreds = Math.floor(s.distance / 1000);
      // Score is distance / 10, so every 1000px is 100 points.
      if (Math.floor((s.distance - dx) / 1000) < prevHundreds) s.flashUntil = performance.now() + 700;

      s.velocity += GRAVITY * step;
      s.playerY = Math.min(0, s.playerY + s.velocity * step);
      if (s.playerY === 0) s.velocity = 0;

      for (const o of s.obstacles) o.x -= o.kind === "plane" ? dx * 1.12 : dx;
      s.obstacles = s.obstacles.filter((o) => o.x + o.w > -10);
      for (const c of s.clouds) c.x -= dx * 0.2;
      s.clouds = s.clouds.filter((c) => c.x > -50);
      if (s.clouds.length < 3 && Math.random() < 0.004 * step) s.clouds.push({ x: WIDTH + 20, y: 20 + Math.random() * 50 });

      s.nextSpawnIn -= dx;
      if (s.nextSpawnIn <= 0) spawn(s);

      const bottom = GROUND_Y + s.playerY;
      const player =
        s.ducking && s.playerY === 0
          ? { x: PLAYER_X + 5, y: bottom - 28, w: 22, h: 27 }
          : { x: PLAYER_X + 8, y: bottom - 42, w: 13, h: 40 };
      if (s.obstacles.some((o) => overlaps(player, hitbox(o)))) {
        s.status = "over";
        const score = Math.floor(s.distance / 10);
        if (score > s.highScore) {
          s.highScore = score;
          writeHighScore(score);
        }
        callbacks.current.onGameOver?.(score);
      }
    }

    function render(s: GameState, now: number) {
      const style = getComputedStyle(canvas!);
      const ink = style.color;
      const bg = style.getPropertyValue("--background").trim() || "#fff";
      // Canvas fonts can't reference CSS variables — resolve next/font's names.
      const mono = `${style.getPropertyValue("--font-jetbrains-mono").trim() || "ui-monospace"}, monospace`;
      const sans = `${style.getPropertyValue("--font-geist-sans").trim() || "system-ui"}, sans-serif`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.clearRect(0, 0, WIDTH, HEIGHT);

      for (const c of s.clouds) drawCloud(ctx!, c.x, c.y, ink);

      // Ground with a few pebbles that scroll.
      ctx!.strokeStyle = ink;
      ctx!.lineWidth = 1;
      ctx!.beginPath();
      ctx!.moveTo(0, GROUND_Y + 0.5);
      ctx!.lineTo(WIDTH, GROUND_Y + 0.5);
      ctx!.stroke();
      ctx!.fillStyle = ink;
      const offset = s.distance % 60;
      for (let px = -offset; px < WIDTH; px += 60) {
        ctx!.fillRect(px + 13, GROUND_Y + 5, 2, 1);
        ctx!.fillRect(px + 41, GROUND_Y + 9, 3, 1);
      }

      for (const o of s.obstacles) {
        if (o.kind === "plane") drawPlane(ctx!, o.x, o.y, Math.floor(now / 180) % 2, ink);
        else if (o.kind === "passport") drawPassport(ctx!, o.x, o.y, o.w, o.h, ink, bg);
        else if (o.kind === "suitcase") drawSuitcase(ctx!, o.x, o.y, o.w, o.h, ink, bg);
        else {
          // A big suitcase with a small one stacked against it.
          drawSuitcase(ctx!, o.x, o.y + 4, 24, o.h - 4, ink, bg);
          drawSuitcase(ctx!, o.x + 26, o.y + 10, 16, o.h - 10, ink, bg);
        }
      }

      const airborne = s.playerY < 0;
      // Stride follows distance travelled, so the legs speed up with the game;
      // mid-jump they hold a tucked half-stride.
      const stride = s.status !== "running" ? 0 : airborne ? 0.4 : (1 - Math.cos(s.distance * 0.035)) / 2;
      drawPlayer(ctx!, sprites, PLAYER_X, GROUND_Y + s.playerY, stride, s.ducking && !airborne);

      // Score, top right — blinks briefly at every 100 like the original.
      const score = Math.floor(s.distance / 10);
      ctx!.font = `600 13px ${mono}`;
      ctx!.textAlign = "right";
      ctx!.fillStyle = ink;
      const blinkOff = now < s.flashUntil && Math.floor(now / 120) % 2 === 0;
      const hi = s.highScore > 0 ? `HI ${String(s.highScore).padStart(5, "0")}  ` : "";
      ctx!.globalAlpha = 0.6;
      ctx!.fillText(hi, WIDTH - 10 - ctx!.measureText(String(score).padStart(5, "0")).width, 20);
      ctx!.globalAlpha = 1;
      if (!blinkOff) ctx!.fillText(String(score).padStart(5, "0"), WIDTH - 10, 20);

      ctx!.textAlign = "center";
      if (s.status === "ready") {
        ctx!.font = `500 13px ${sans}`;
        ctx!.fillText("Press space or tap to start", WIDTH / 2, 70);
      } else if (s.status === "over") {
        ctx!.font = `700 16px ${mono}`;
        ctx!.fillText("G A M E   O V E R", WIDTH / 2, 64);
        ctx!.font = `500 12px ${sans}`;
        ctx!.globalAlpha = 0.7;
        ctx!.fillText("Press space or tap to fly again", WIDTH / 2, 86);
        ctx!.globalAlpha = 1;
      }
    }

    function loop(now: number) {
      const s = stateRef.current!;
      const step = Math.min(3, (now - last) / (1000 / 60));
      last = now;
      update(s, step);
      render(s, now);
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [active, jump, setDucking]);

  return (
    <canvas
      ref={canvasRef}
      className="text-foreground block w-full touch-none select-none"
      style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}
      onPointerDown={(e) => {
        e.preventDefault();
        jump();
      }}
      aria-label="AIESEC runner game. Press space or tap to jump, down arrow to duck."
      role="img"
    />
  );
}

// Full-screen "You're offline" screen with the game, mounted once in the
// root layout. Stays up after the connection returns (so a game in
// progress isn't yanked away) and lets the person dismiss it themselves.
export function OfflineGameOverlay() {
  const [visible, setVisible] = useState(false);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    function goOffline() {
      setOnline(false);
      setVisible(true);
    }
    function goOnline() {
      setOnline(true);
    }
    if (!navigator.onLine) goOffline();
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="offline-game-title"
      className="bg-background/95 text-foreground fixed inset-0 z-[100] flex font-sans items-center justify-center p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl space-y-5">
        <div className="space-y-2">
          {online ? (
            <Wifi className="text-muted-foreground size-8" aria-hidden />
          ) : (
            <WifiOff className="text-muted-foreground size-8" aria-hidden />
          )}
          <h2 id="offline-game-title" className="text-xl font-semibold tracking-tight">
            {online ? "You're back online" : "No internet"}
          </h2>
          <p className="text-muted-foreground text-sm">
            {online
              ? "Your connection is back. Finish your run, or head back to TEA."
              : "Check your connection. While you wait, help the AIESECer dodge the luggage and planes on the way to their exchange."}
          </p>
        </div>

        <AiesecRunnerGame active={visible} />

        <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-3 text-xs">
          <span>Space / ↑ or tap to jump · ↓ to duck</span>
          {online && (
            <Button size="sm" onClick={() => setVisible(false)}>
              Back to TEA
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
