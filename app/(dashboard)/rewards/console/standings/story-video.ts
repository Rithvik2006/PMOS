export type StoryMember = { name: string; points: number; photoUrl?: string | null };

const WIDTH = 1080;
const HEIGHT = 1920;
const CREAM = "#fffbed";
const INK = "#301513";
const RED = "#811f19";
const POINTS = new Intl.NumberFormat("en-IN");

function rounded(
  ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number,
  radius: number, color: string | CanvasGradient,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = color;
  ctx.fill();
}

function fitText(ctx: CanvasRenderingContext2D, value: string, maxWidth: number) {
  if (ctx.measureText(value).width <= maxWidth) return value;
  const chars = Array.from(value);
  while (chars.length && ctx.measureText(chars.join("") + "…").width > maxWidth) chars.pop();
  return chars.join("").trimEnd() + "…";
}

function podiumName(ctx: CanvasRenderingContext2D, name: string, x: number, y: number) {
  const words = name.trim().split(/\s+/);
  const maxWidth = 242;
  ctx.font = "bold 29px Georgia, serif";
  const lines: string[] = [];
  while (words.length && lines.length < 2) {
    let line = words.shift()!;
    while (words.length && ctx.measureText(line + " " + words[0]).width <= maxWidth) {
      line += " " + words.shift();
    }
    lines.push(line);
  }
  if (words.length) lines[lines.length - 1] += " " + words.join(" ");
  ctx.fillStyle = INK;
  lines.forEach((line, index) => ctx.fillText(fitText(ctx, line, maxWidth), x, y - (lines.length - index - 1) * 33));
}

const FLOOR = 1198;
const STEPS = [
  { rank: 3, x: 690, top: 1065, width: 258, light: "#f5d3ae", dark: "#b67450", start: 1.35 },
  { rank: 2, x: 132, top: 1020, width: 258, light: "#eee1d7", dark: "#a77363", start: 2.05 },
  { rank: 1, x: 399, top: 947, width: 282, light: "#9a3021", dark: "#58100c", start: 2.85 },
];

function drawStep(ctx: CanvasRenderingContext2D, step: typeof STEPS[number], member: StoryMember, photo?: ImageBitmap) {
  const { x, top, width, rank } = step;
  const winner = rank === 1;
  const middle = x + width / 2;
  const background = ctx.createLinearGradient(x, top, x + width, FLOOR);
  background.addColorStop(0, step.light);
  background.addColorStop(1, step.dark);
  rounded(ctx, x, top, width, FLOOR - top, 18, background);
  podiumName(ctx, member.name, middle, top - 53);
  ctx.fillStyle = RED;
  ctx.font = "600 24px Arial, sans-serif";
  ctx.fillText(`${POINTS.format(member.points)} pts`, middle, top - 20);

  const radius = winner ? 78 : rank === 2 ? 61 : 48;
  const center = top + (FLOOR - top) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(middle, center, radius, 0, 2 * Math.PI);
  ctx.fillStyle = winner ? "#e6ac50" : "#faebdf";
  ctx.fill();
  ctx.clip();
  if (photo) {
    const size = Math.min(photo.width, photo.height);
    ctx.drawImage(photo, (photo.width - size) / 2, (photo.height - size) / 2, size, size,
      middle - radius, center - radius, radius * 2, radius * 2);
  } else {
    const parts = member.name.trim().split(/\s+/);
    const initials = ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
    ctx.fillStyle = INK;
    ctx.textBaseline = "middle";
    ctx.font = `bold ${Math.round(radius * 0.70)}px Georgia, serif`;
    ctx.fillText(initials, middle, center);
  }
  ctx.restore();
  ctx.strokeStyle = winner ? "#f3ce80" : "#fff8ea";
  ctx.lineWidth = winner ? 7 : 5;
  ctx.stroke();

  const badgeX = middle + radius * 0.78;
  const badgeY = center + radius * 0.69;
  const badgeRadius = winner ? 27 : 22;
  rounded(ctx, badgeX - badgeRadius, badgeY - badgeRadius, badgeRadius * 2, badgeRadius * 2, badgeRadius,
    winner ? "#f3ce80" : "#fff8ea");
  ctx.fillStyle = INK;
  ctx.font = `bold ${winner ? 32 : 26}px Georgia, serif`;
  ctx.textBaseline = "middle";
  ctx.fillText(String(rank), badgeX, badgeY);
}

function drawHeading(ctx: CanvasRenderingContext2D) {
  ctx.textAlign = "center";
  ctx.fillStyle = RED;
  ctx.font = "bold 34px Georgia, serif";
  ctx.fillText("Member Leaderboard", 540, 790);
  ctx.fillStyle = "#c69664";
  ctx.fillRect(510, 808, 60, 2);
}

function drawRankRow(ctx: CanvasRenderingContext2D, member: StoryMember, index: number, y: number) {
  rounded(ctx, 136, y, 808, 66, 12, index === 0 ? "#f2e3cf" : "#f6e9d9");
  ctx.fillStyle = RED;
  ctx.font = "bold 30px Georgia, serif";
  ctx.fillText(String(index + 4), 171, y + 43);
  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  ctx.font = "bold 29px Georgia, serif";
  ctx.fillText(fitText(ctx, member.name, 530), 214, y + 43);
  ctx.textAlign = "right";
  ctx.font = "600 24px Arial, sans-serif";
  ctx.fillText(`${POINTS.format(member.points)} pts`, 914, y + 43);
}

function drawTrailingRanks(ctx: CanvasRenderingContext2D, memberCount: number) {
  // Only the top five names are published in the video. Suggest the lower
  // ranks with blurred silhouettes and leave the area below for the sticker.
  const trailing = Math.min(Math.max(0, memberCount - 5), 3);
  for (let i = 0; i < trailing; i++) {
    const y = 1379 + i * 43;
    ctx.save();
    ctx.filter = `blur(${6 + i * 4}px)`;
    ctx.globalAlpha = 0.62 - i * 0.14;
    rounded(ctx, 140, y, 800, 30, 12, "#e7cdb3");
    rounded(ctx, 168, y + 9, 26, 10, 5, "#975938");
    rounded(ctx, 218, y + 9, 240 + i * 34, 10, 5, "#975938");
    rounded(ctx, 816, y + 9, 90, 10, 5, "#975938");
    ctx.restore();
  }
  const fade = ctx.createLinearGradient(0, 1358, 0, 1535);
  fade.addColorStop(0, "rgba(255,251,237,0)");
  fade.addColorStop(1, CREAM);
  ctx.fillStyle = fade;
  ctx.fillRect(123, 1358, 834, 183);
}

async function loadPhoto(url: string | null | undefined, signal: AbortSignal) {
  if (!url || !/^https?:\/\//i.test(url)) return;
  const proxy = `/rewards/console/standings/story-photo?url=${encodeURIComponent(url)}`;
  for (const source of [url, proxy]) {
    if (signal.aborted) return;
    try {
      const response = await fetch(source, { signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]) });
      if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) continue;
      const blob = await response.blob();
      const photo = await createImageBitmap(blob);
      if (!signal.aborted) return photo;
      photo.close();
    } catch {
      // A missing or inaccessible photo uses the same initials as the standings.
    }
  }
}

function makeLayer(x: number, y: number, width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Video graphics are unavailable in this browser.");
  ctx.translate(-x, -y);
  ctx.textAlign = "center";
  draw(ctx);
  return { canvas, x, y };
}

function createScene(month: string, members: StoryMember[], memberCount: number, photos: (ImageBitmap | undefined)[]) {
  const base = makeLayer(90, 449, 911, 1124, (ctx) => {
    // Mask the month and leaderboard placeholders from the original video.
    rounded(ctx, 241, 449, 598, 126, 20, "#fffdf0");
    ctx.fillStyle = CREAM;
    ctx.fillRect(91, 715, 908, 857);
    ctx.strokeStyle = "#be8a58";
    ctx.lineWidth = 2;
    ctx.strokeRect(108, 733, 864, 814);
  });
  const title = makeLayer(242, 450, 596, 125, (ctx) => {
    ctx.fillStyle = INK;
    ctx.font = "bold 92px Georgia, serif";
    ctx.fillText(month, 540, 548, 558);
  });
  const heading = makeLayer(280, 744, 520, 81, drawHeading);
  const podium = STEPS.flatMap((step) => {
    const member = members[step.rank - 1];
    if (!member) return [];
    const layer = makeLayer(step.x, step.top - 122, step.width, FLOOR - step.top + 122,
      (ctx) => drawStep(ctx, step, member, photos[step.rank - 1]));
    return [{ layer, start: step.start }];
  });
  const rows = members.slice(3, 5).map((member, index) => {
    const y = 1225 + index * 78;
    return makeLayer(136, y, 808, 66, (ctx) => drawRankRow(ctx, member, index, y));
  });
  const trailing = makeLayer(110, 1369, 860, 174, (ctx) => drawTrailingRanks(ctx, memberCount));

  return (ctx: CanvasRenderingContext2D, time: number) => {
    function reveal(layer: typeof base, start: number, duration: number, dx: number, dy: number) {
      if (time < start) return;
      const progress = 1 - (1 - Math.min((time - start) / duration, 1)) ** 3;
      ctx.globalAlpha = progress;
      ctx.drawImage(layer.canvas, layer.x + dx * (1 - progress), layer.y + dy * (1 - progress));
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(base.canvas, base.x, base.y);
    reveal(title, 0.38, 0.65, 0, 12);
    reveal(heading, 0.85, 0.55, 0, 12);
    podium.forEach(({ layer, start }) => reveal(layer, start, 0.72, 0, 56));
    rows.forEach((layer, index) => reveal(layer, 3.95 + index * 0.43, 0.65, index === 0 ? -45 : 45, 0));
    reveal(trailing, 4.95, 0.9, 0, 8);
  };
}

export async function recordStory({
  month, members, memberCount, signal, onProgress,
}: {
  month: string;
  members: StoryMember[];
  memberCount: number;
  signal: AbortSignal;
  onProgress: (percentage: number) => void;
}) {
  const mimeType = typeof MediaRecorder !== "undefined"
    ? ["video/mp4;codecs=avc1.420034", "video/mp4;codecs=avc1"].find((type) => MediaRecorder.isTypeSupported(type))
    : undefined;
  const canvas = document.createElement("canvas");
  if (!mimeType || !canvas.captureStream) {
    throw new Error("This browser can’t create the Story MP4. Try Chrome or Edge on a computer.");
  }
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Video graphics are unavailable in this browser.");
  const photos = await Promise.all(members.slice(0, 3).map((member) => loadPhoto(member.photoUrl, signal)));
  let drawScene: ReturnType<typeof createScene>;
  try {
    signal.throwIfAborted();
    drawScene = createScene(month, members, memberCount, photos);
  } finally {
    photos.forEach((photo) => photo?.close());
  }

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  const stream = canvas.captureStream(30);
  let recorder: MediaRecorder | undefined;
  let frame = 0;
  const recording = new AbortController();
  const stop = AbortSignal.any([signal, recording.signal]);
  const abortOnHidden = () => {
    if (document.hidden) recording.abort(new Error("Keep this tab open while the Story video is being prepared."));
  };
  document.addEventListener("visibilitychange", abortOnHidden);
  let deadline = 0;
  try {
    return await new Promise<Blob>((resolve, reject) => {
      const fail = () => reject(new Error("Couldn’t create the Story video. Try again in Chrome or Edge."));
      stop.addEventListener("abort", () => reject(stop.reason), { once: true });
      abortOnHidden();
      if (stop.aborted) {
        reject(stop.reason);
        return;
      }
      deadline = window.setTimeout(fail, 60_000);
      video.onerror = fail;
      video.onloadeddata = () => {
        try {
          const activeRecorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 9_000_000 });
          recorder = activeRecorder;
          const chunks: Blob[] = [];
          activeRecorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
          activeRecorder.onerror = fail;
          activeRecorder.onstop = () => {
            if (!chunks.length) fail();
            else resolve(new Blob(chunks, { type: "video/mp4" }));
          };
          function render() {
            ctx!.drawImage(video, 0, 0, WIDTH, HEIGHT);
            drawScene(ctx!, video.currentTime);
            onProgress(Math.min(99, Math.floor(100 * video.currentTime / video.duration)));
          }
          function tick() {
            render();
            frame = requestAnimationFrame(tick);
          }
          video.onended = () => {
            cancelAnimationFrame(frame);
            activeRecorder.stop();
          };
          render();
          activeRecorder.start();
          void video.play().then(() => {
            if (!stop.aborted && activeRecorder.state === "recording") tick();
          }).catch(fail);
        } catch {
          fail();
        }
      };
      video.src = "/rnr-story-template.mp4";
    });
  } finally {
    clearTimeout(deadline);
    document.removeEventListener("visibilitychange", abortOnHidden);
    recording.abort();
    cancelAnimationFrame(frame);
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (recorder?.state === "recording") recorder.stop();
    stream.getTracks().forEach((track) => track.stop());
  }
}
