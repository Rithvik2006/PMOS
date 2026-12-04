export type StoryMember = { name: string; points: number; photoUrl?: string | null; department?: string | null };

const WIDTH = 1080;
const HEIGHT = 1920;
const PANEL = "#fae8e8";
const FPS = 30;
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

const FLOOR = 1134;
const STEPS = [
  { rank: 3, x: 665, top: 1026, light: "#ffb76a", dark: "#ff8c1e", start: 1.65 },
  { rank: 2, x: 182, top: 996, light: "#c7d3e0", dark: "#91a1b8", start: 2.02 },
  { rank: 1, x: 424, top: 927, light: "#ffb700", dark: "#ff6d06", start: 2.39 },
];

function drawAvatar(ctx: CanvasRenderingContext2D, member: StoryMember, photo: ImageBitmap | undefined, x: number, y: number, radius: number) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fillStyle = "#f3e2e1";
  ctx.fill();
  ctx.clip();
  if (photo) {
    const size = Math.min(photo.width, photo.height);
    ctx.drawImage(photo, (photo.width - size) / 2, (photo.height - size) / 2, size, size,
      x - radius, y - radius, 2 * radius, 2 * radius);
  } else {
    const parts = member.name.trim().split(/\s+/);
    const initials = ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#dfbcbc";
    ctx.stroke();
    ctx.fillStyle = "#74514e";
    ctx.font = "23px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initials, x, y);
  }
  ctx.restore();
}

function drawStep(ctx: CanvasRenderingContext2D, step: typeof STEPS[number], member: StoryMember, photo?: ImageBitmap) {
  const { x, top, rank } = step;
  const width = 224;
  const center = x + width / 2;
  const gradient = ctx.createLinearGradient(0, top, 0, FLOOR);
  gradient.addColorStop(0, step.light);
  gradient.addColorStop(1, step.dark);
  rounded(ctx, x, top, width, FLOOR - top, 10, gradient);

  drawAvatar(ctx, member, photo, center, top - 139, 31);
  ctx.fillStyle = INK;
  ctx.font = "25px Georgia, serif";
  ctx.fillText(fitText(ctx, member.name, width + 6), center, top - 76);
  ctx.fillStyle = "#74514e";
  ctx.font = "21px Georgia, serif";
  ctx.fillText(member.department ?? "", center, top - 47, width + 6);
  ctx.fillStyle = INK;
  ctx.font = "bold 24px Georgia, serif";
  ctx.fillText(POINTS.format(member.points) + " pts", center, top - 21);

  ctx.fillStyle = rank === 1 ? "#fffaf0" : rank === 2 ? "#344458" : "#743c1d";
  ctx.textBaseline = "middle";
  ctx.fillText("#" + rank, center, (top + FLOOR) / 2);
}

function drawRankRow(ctx: CanvasRenderingContext2D, member: StoryMember, photo: ImageBitmap | undefined, rank: number, y: number) {
  rounded(ctx, 106, y, 868, 90, 12, "#fff6f6");
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#e3bcbc";
  ctx.stroke();
  ctx.fillStyle = "#795653";
  ctx.font = "24px Georgia, serif";
  ctx.fillText("#" + rank, 143, y + 53);
  drawAvatar(ctx, member, photo, 210, y + 45, 28);
  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  ctx.font = "26px Georgia, serif";
  ctx.fillText(fitText(ctx, member.name, 525), 257, y + 39);
  ctx.fillStyle = "#74514e";
  ctx.font = "21px Georgia, serif";
  ctx.fillText(fitText(ctx, member.department ?? "", 525), 257, y + 66);
  ctx.textAlign = "right";
  ctx.fillStyle = INK;
  ctx.font = "bold 29px Georgia, serif";
  ctx.fillText(POINTS.format(member.points), 952, y + 40);
  ctx.fillStyle = RED;
  ctx.font = "17px Georgia, serif";
  ctx.fillText("POINTS", 952, y + 65);
}

function drawTrailingRanks(ctx: CanvasRenderingContext2D, memberCount: number) {
  // Only the top five names are published in the video. Suggest the lower
  // ranks with blurred silhouettes and leave the area below for the sticker.
  const trailing = Math.min(Math.max(0, memberCount - 5), 3);
  for (let i = 0; i < trailing; i++) {
    const y = 1370 + i * 43;
    ctx.save();
    ctx.filter = `blur(${6 + i * 4}px)`;
    ctx.globalAlpha = 0.62 - i * 0.14;
    rounded(ctx, 140, y, 800, 30, 12, "#e8caca");
    rounded(ctx, 168, y + 9, 26, 10, 5, "#93716e");
    rounded(ctx, 218, y + 9, 240 + i * 34, 10, 5, "#93716e");
    rounded(ctx, 816, y + 9, 90, 10, 5, "#93716e");
    ctx.restore();
  }
  const fade = ctx.createLinearGradient(0, 1360, 0, 1525);
  fade.addColorStop(0, "rgba(250,232,232,0)");
  fade.addColorStop(1, PANEL);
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
    ctx.fillStyle = PANEL;
    ctx.fillRect(91, 715, 908, 857);
  });
  const title = makeLayer(242, 450, 596, 125, (ctx) => {
    ctx.fillStyle = INK;
    ctx.font = "bold 92px Georgia, serif";
    ctx.fillText(month, 540, 548, 558);
  });
  const podium = STEPS.flatMap((step) => {
    const member = members[step.rank - 1];
    if (!member) return [];
    const layer = makeLayer(step.x - 4, step.top - 175, 232, FLOOR - step.top + 175,
      (ctx) => drawStep(ctx, step, member, photos[step.rank - 1]));
    return [{ layer, start: step.start }];
  });
  const rows = members.slice(3, 5).map((member, index) => {
    const y = 1160 + index * 102;
    return makeLayer(104, y - 2, 872, 94, (ctx) => drawRankRow(ctx, member, photos[index + 3], index + 4, y));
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
    podium.forEach(({ layer, start }) => reveal(layer, start, 0.85, 0, 40));
    rows.forEach((layer, index) => reveal(layer, 3.15 + index * 0.34, 0.75, 0, 25));
    reveal(trailing, 3.95, 0.9, 0, 8);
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
  const { BlobSource, BufferTarget, CanvasSink, CanvasSource, Input, MP4, Mp4OutputFormat, Output, canEncodeVideo } = await import("mediabunny");
  const bitrate = 7_000_000;
  if (!await canEncodeVideo("avc", { width: WIDTH, height: HEIGHT, bitrate })) {
    throw new Error("This browser can’t encode the Story MP4. Try Chrome or Edge on a computer.");
  }

  const template = await fetch("/rnr-story-template.mp4", { signal });
  if (!template.ok) throw new Error("Couldn’t load the Story template.");
  const input = new Input({ source: new BlobSource(await template.blob()), formats: [MP4] });
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat(), target });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error("The Story template has no video track.");
    const duration = await track.computeDuration();
    const frameCount = Math.ceil(duration * FPS);
    const frames = new CanvasSink(track, { poolSize: 2 }).canvasesAtTimestamps(
      Array.from({ length: frameCount }, (_, index) => index / FPS),
    );
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Video graphics are unavailable in this browser.");
    const photos = await Promise.all(members.slice(0, 5).map((member) => loadPhoto(member.photoUrl, signal)));
    let drawScene: ReturnType<typeof createScene>;
    try {
      signal.throwIfAborted();
      drawScene = createScene(month, members, memberCount, photos);
    } finally {
      photos.forEach((photo) => photo?.close());
    }
    const encoder = new CanvasSource(canvas, { codec: "avc", bitrate });
    output.addVideoTrack(encoder, { frameRate: FPS });
    await output.start();
    let index = 0;
    // Fixed output timestamps keep the transitions moving even if rendering
    // takes longer than real time on the current device.
    for await (const frame of frames) {
      signal.throwIfAborted();
      const time = index / FPS;
      if (!frame) throw new Error("Couldn’t read a frame from the Story template.");
      ctx.drawImage(frame.canvas, 0, 0, WIDTH, HEIGHT);
      drawScene(ctx, time);
      await encoder.add(time, 1 / FPS);
      index++;
      onProgress(Math.min(99, Math.floor(index * 100 / frameCount)));
    }
    signal.throwIfAborted();
    await output.finalize();
    if (!target.buffer) throw new Error("Couldn’t finish the Story MP4.");
    return new Blob([target.buffer], { type: "video/mp4" });
  } finally {
    input.dispose();
    if (output.state === "started") await output.cancel();
  }
}
